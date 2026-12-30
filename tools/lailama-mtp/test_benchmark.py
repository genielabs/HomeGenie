import unittest

from benchmark import command, counters, verify


class BenchmarkTests(unittest.TestCase):
    def test_quant_requires_both_matching_splits(self):
        from benchmark import MODELS, resolve_model
        from pathlib import Path
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            for quant in ("q3", "q8"):
                first = directory / MODELS[quant]
                second = directory / first.name.replace("00001-", "00002-")
                first.write_bytes(b"GGUF")
                with self.assertRaises(ValueError):
                    resolve_model(None, quant, directory)
                second.write_bytes(b"GGUF")
                self.assertEqual(resolve_model(None, quant, directory), first.resolve())
                self.assertEqual(resolve_model(first, "q3", directory), first.resolve())
                with self.assertRaises(ValueError):
                    resolve_model(second, quant, directory)

    def test_vulkan_allocation_evidence(self):
        from benchmark import vulkan_model_mib
        info = "verbosity = 3\nVulkan0: Intel Iris Xe\nmodel loaded\nlistening on http://127.0.0.1"
        self.assertIsNone(vulkan_model_mib(info))
        self.assertIsNone(vulkan_model_mib("CPU model buffer size = 800 MiB\nVulkan0 KV buffer size = 512 MiB"))
        self.assertIsNone(vulkan_model_mib("Vulkan1 model buffer size = 120 MiB"))
        self.assertEqual(vulkan_model_mib("Vulkan0 model buffer size = 0.00 MiB"), 0)
        self.assertEqual(vulkan_model_mib("load_tensors:    Vulkan0 model buffer size =  321.50 MiB"), 321.5)

    def test_wait_for_gpu_release(self):
        from unittest.mock import patch
        from benchmark import wait_for_memory
        def stats(gib):
            return dict(MemAvailableKiB=gib*1024**2, SwapFreeKiB=1024**2)
        with patch("benchmark.memory", side_effect=[stats(16), stats(24), stats(15)]), patch("benchmark.time.sleep") as sleep:
            wait_for_memory(3)
            sleep.assert_called_once()
            with self.assertRaisesRegex(RuntimeError, "15.00 GiB"):
                wait_for_memory(7, timeout=0)

    def test_resume_only_matching_complete_depths(self):
        import json
        import tempfile
        from pathlib import Path
        from benchmark import resume_completed
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp)
            dst = src / "new"
            dst.mkdir()
            setup = dict(version="v", promptSha256="abc", draftSha256=None,
                         args=dict(tokens=64, repeats=1), commands=[["old", "-m", "Q8"]])
            (src/"setup.json").write_text(json.dumps(setup))
            row = dict(depth=0, run=1, seed=5735, method="none", tokens=64, tps=7, drafted=0, accepted=0)
            (src/"samples.jsonl").write_text(json.dumps(row))
            setup["commands"][0][0] = "new"
            self.assertEqual(resume_completed(src, dst, setup, [0, 3]), {0})
            self.assertEqual(json.loads((dst/"samples.jsonl").read_text()), row)
            setup["commands"][0][-1] = "Q3"
            with self.assertRaises(ValueError):
                resume_completed(src, dst, setup, [0, 3])

    def test_depths(self):
        for d in range(4):
            args = command("server", "model", 9000, d)
            self.assertEqual(args[args.index("--spec-type")+1], "draft-mtp" if d else "none")
            self.assertIn("Vulkan0", args)
            self.assertEqual(args[args.index("-lv")+1], "4")
            if d:
                self.assertEqual(args[-2:], ["--spec-draft-n-max", str(d)])
            else:
                self.assertNotIn("--spec-draft-n-max", args)

    def test_counter_names(self):
        self.assertEqual(counters("""# TYPE llamacpp:spec_decode_num_draft_tokens_total counter
llamacpp:spec_decode_num_draft_tokens_total 1.21e+02
llamacpp:spec_decode_num_accepted_tokens_total 90
llamacpp:spec_decode_num_drafts_total 65"""), (121, 90))

    def test_missing_and_inconsistent_metrics(self):
        verify(0, 0, 0)
        verify(2, 100, 54)
        for case in [(0, 5, 4), (1, 0, 0), (2, 50, 51), (3, 5, -1)]:
            with self.assertRaises(ValueError):
                verify(*case)

    def test_isolated_matrix(self):
        import benchmark
        import json
        from pathlib import Path
        import tempfile
        from types import SimpleNamespace
        from unittest.mock import patch, MagicMock

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            args = SimpleNamespace(server="llama-server", model="model", tokens=128, repeats=1)
            for d in (0, 1, 2, 3, 7):
                if d == 7:
                    args.dflash2 = "draft.gguf"
                proc = MagicMock()
                proc.poll.return_value = None
                def start(cmd, stdout, **kwargs):
                    print("Vulkan0 model buffer size = 123 MiB", file=stdout, flush=True)
                    return proc
                result = json.dumps(dict(content="sample", timings=dict(prompt_n=100, prompt_ms=200,
                    predicted_n=128, predicted_per_second=6, predicted_ms=21000)))
                records = ['{"status":"ok"}', '', result, '', result,
                           f'llamacpp:spec_decode_num_draft_tokens_total {d*32}\nllamacpp:spec_decode_num_accepted_tokens_total {d*16}']
                replies = []
                for item in records:
                    obj = MagicMock()
                    obj.__enter__.return_value.read.return_value = item.encode()
                    replies.append(obj)
                with patch.object(benchmark.HTTP, "open", side_effect=replies), \
                     patch.object(benchmark.subprocess, "Popen", side_effect=start), \
                     patch.object(benchmark, "memory", return_value={}):
                    benchmark.run(args, root, "test", d)
                proc.terminate.assert_called_once()
            rows = [json.loads(row) for row in (root/"samples.jsonl").read_text().splitlines()]
            self.assertEqual([row["depth"] for row in rows], [0, 1, 2, 3, 7])

            self.assertEqual(json.loads((root/"greedy.jsonl").read_text())["text"], "sample")
            self.assertEqual(rows[-1]["method"], "draft-dflash2")
            self.assertEqual(rows[-1]["acceptance"], 0.5)

    def test_dflash_comparison(self):
        for depth, method in [(0, "none"), (3, "draft-mtp"), (7, "draft-dflash2")]:
            cmd = command("server", "model", 9000, depth, "draft.gguf")
            self.assertEqual(cmd[cmd.index("--spec-type")+1], method)
            self.assertEqual(cmd[cmd.index("-fa")+1], "on")
            self.assertEqual("draft.gguf" in cmd, depth == 7)
            if depth == 7:
                self.assertEqual(cmd[cmd.index("--spec-draft-device")+1], "Vulkan0")
                self.assertEqual(cmd[cmd.index("--spec-draft-n-max")+1], "7")

    def test_corrupt_draft(self):
        from benchmark import check_draft
        from pathlib import Path
        with self.assertRaises(ValueError):
            check_draft(Path(__file__))
