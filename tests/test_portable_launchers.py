"""Portable launcher smoke tests; run with Python 3 and bash (no HG server needed)."""
import os
import pathlib
import plistlib
import shutil
import subprocess
import tempfile
import unittest

REPO = pathlib.Path(__file__).resolve().parents[1]
SOURCE = REPO / 'assets/deploy/portable'
BASH = os.environ.get('BASH_EXECUTABLE') or shutil.which('bash')


@unittest.skipUnless(BASH, 'bash is required')
class PortableLauncherTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='HG portable ')
        self.root = pathlib.Path(self.temp.name)
        (self.root / 'homegenie').mkdir()

    def tearDown(self):
        self.temp.cleanup()

    def shell(self, script, *args, cwd=None, env=None):
        return subprocess.run([BASH, str(script), *map(str, args)], cwd=cwd or self.root,
                              env=env, text=True, capture_output=True, timeout=30, check=True)

    def stage(self, runtime):
        self.shell(SOURCE / 'prepare.sh', runtime, '.')

    def test_linux_menu_install_and_platform_files(self):
        self.stage('linux-arm64')
        self.assertTrue((self.root / 'start.sh').is_file())
        self.assertTrue((self.root / 'install-service.sh').is_file())
        self.assertFalse((self.root / 'HomeGenie.app').exists())
        env = dict(os.environ, XDG_DATA_HOME='./user data')
        self.shell(self.root / 'install-desktop.sh', env=env)
        entry = (self.root / 'user data/applications/homegenie.desktop').read_text()
        self.assertIn('Terminal=false', entry)
        self.assertIn('Exec=/bin/bash "', entry)
        self.assertIn('HG portable ', entry)
        self.assertIn('/launcher/desktop-launch.sh"', entry)

    def test_mac_bundle(self):
        self.stage('osx-x64')
        bundle = self.root / 'HomeGenie.app/Contents'
        info = plistlib.loads((bundle / 'Info.plist').read_bytes())
        self.assertTrue(info['LSUIElement'])
        self.assertTrue(info['LSMultipleInstancesProhibited'])
        self.assertTrue((bundle / 'MacOS' / info['CFBundleExecutable']).is_file())
        self.assertEqual((bundle / 'Resources/HomeGenie.icns').read_bytes()[:4], b'icns')
        self.assertTrue((self.root / 'start.command').is_file())
        self.assertFalse((self.root / 'install-service.sh').exists())

    def fake_server(self, code):
        target = self.root / 'homegenie/HomeGenie'
        target.write_text('#!/usr/bin/env bash\n' + code, encoding='utf-8', newline='\n')
        target.chmod(0o755)

    def test_requested_restart_keeps_arguments(self):
        self.stage('linux-x64')
        self.fake_server('''printf '%s\\n' "$*" >> invocations
if [[ ! -f restarted ]]; then touch restarted; exit 1; fi
exit 0
''')
        self.shell(self.root / 'start.sh', '--no-browser', '--example', 'two words')
        self.assertEqual((self.root / 'homegenie/invocations').read_text().splitlines(),
                         ['--example two words', '--example two words'])

    def test_browser_default_and_non_restart_exit(self):
        self.stage('osx-x64')
        self.fake_server('printf "%s\\n" "$*" > arguments\nexit 0\n')
        self.shell(self.root / 'start.command')
        self.assertEqual((self.root / 'homegenie/arguments').read_text().strip(), '--start-browser')
        self.fake_server('exit 7\n')
        result = subprocess.run([BASH, str(self.root / 'start.command')], cwd=self.root, timeout=10)
        self.assertEqual(result.returncode, 7)

    def test_supervisor_forwards_shutdown(self):
        self.stage('linux-x64')
        self.fake_server("trap 'echo stopped > stopped; exit 0' TERM\necho ready > ready\nwhile true; do sleep .1; done\n")
        harness = self.root / 'stop-test.sh'
        harness.write_text('''#!/usr/bin/env bash
set -eu
bash ./start.sh --no-browser &
supervisor=$!
for attempt in {1..100}; do [[ -f homegenie/ready ]] && break; sleep .1; done
test -f homegenie/ready
kill -TERM "$supervisor"
wait "$supervisor"
test -f homegenie/stopped
''', encoding='utf-8', newline='\n')
        self.shell(harness)

    def test_all_release_platforms_are_isolated(self):
        # Stage a tiny release tree. A fake zip checks every archive input and
        # records its file list before pack-all removes the staging files.
        repo = self.root / 'repo'
        deploy = repo / 'assets/deploy'
        shutil.copytree(SOURCE, deploy / 'portable')
        (deploy / 'linux').mkdir()
        shutil.copy(REPO / 'assets/deploy/linux/pack-all.sh', deploy / 'linux')
        release = repo / 'src/HomeGenie/bin/Release'
        (release / 'out').mkdir(parents=True)
        (release / 'launcher').mkdir()
        (release / 'launcher/HomeGenie.exe').write_text('Windows launcher')
        runtimes = ['linux-arm', 'linux-arm64', 'linux-x64', 'linux-x64-cuda12',
                    'linux-x64-vulkan', 'osx-x64', 'win-x64', 'win-x64-cuda12', 'win-x64-vulkan']
        for runtime in runtimes:
            target = release / 'out' / runtime
            target.mkdir()
            (target / 'HomeGenie').write_text('fake binary')
        binaries = self.root / 'bin'
        binaries.mkdir()
        zip_stub = binaries / 'zip'
        zip_stub.write_text('''#!/usr/bin/env bash
set -eu
archive="$1"; shift
test "$1" = -r; shift
for input in "$@"; do test -e "$input"; done
find "$@" -type f > "$archive"
cat README.txt >> "$archive"
''', encoding='utf-8', newline='\n')
        zip_stub.chmod(0o755)
        # Set PATH inside bash so it uses the host's POSIX path separator.
        harness = self.root / 'package-test.sh'
        harness.write_text('''#!/usr/bin/env bash
set -eu
export PATH="$PWD/bin:$PATH"
export VERSION_NUMBER=test
bash ./repo/assets/deploy/linux/pack-all.sh
''', encoding='utf-8', newline='\n')
        self.shell(harness)
        for runtime in runtimes:
            manifest = (release / 'artifacts' / ('homegenie-test_' + runtime + '.zip')).read_text()
            self.assertIn('homegenie/HomeGenie', manifest)
            self.assertIn('\nREADME.txt\n', manifest)
            if runtime.startswith('win-'):
                self.assertIn('HomeGenie for Windows', manifest)
                self.assertIn('\nHomeGenie.exe\n', manifest)
                self.assertNotIn('launcher/', manifest)
                self.assertNotIn('start.sh', manifest)
            elif runtime.startswith('linux-'):
                self.assertIn('HomeGenie for Linux', manifest)
                self.assertIn('install-service.sh', manifest)
                self.assertNotIn('HomeGenie.app', manifest)
            else:
                self.assertIn('HomeGenie for macOS', manifest)
                self.assertIn('HomeGenie.app/Contents/Resources/launcher.js', manifest)
                self.assertNotIn('install-service.sh', manifest)


if __name__ == '__main__':
    unittest.main(verbosity=2)
