/* Native menu-bar launcher using macOS's built-in JavaScript/Objective-C bridge. */
ObjC.import('Cocoa');

function run(argv) {
    var root = argv[0];
    var server = root + '/homegenie';
    var fm = $.NSFileManager.defaultManager;
    var app = $.NSApplication.sharedApplication;
    app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
    var task = null, logHandle = null, restarting = false, quitting = false;
    var translations = {};
    function readText(path) {
        var value = $.NSString.stringWithContentsOfFileEncodingError(path, $.NSUTF8StringEncoding, null);
        return value.isNil() ? '' : ObjC.unwrap(value);
    }
    try {
        var language = ObjC.unwrap($.NSLocale.preferredLanguages.objectAtIndex(0)).split('-')[0];
        translations = JSON.parse(readText(server + '/app/assets/i18n/' + language + '.json'));
    } catch (e) { /* Use English labels when the UI language is unavailable. */ }
    function text(key, fallback) { return translations[key] || fallback; }
    function alert(message) {
        var dialog = $.NSAlert.alloc.init;
        dialog.messageText = $('HomeGenie'); dialog.informativeText = $(String(message));
        dialog.runModal;
    }
    function url() {
        var match = readText(server + '/serviceaddress.txt').match(/^HG_SERVICE_PORT=(\d+)\s*$/m);
        return 'http://localhost:' + (match ? match[1] : '80') + '/';
    }
    function openUi() { $.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString($(url()))); }
    function alive() { return task !== null && Boolean(task.isRunning); }
    function start() {
        if (alive()) return;
        try {
            fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError($(server + '/log'), true, null, null);
            var logPath = server + '/log/launcher.log';
            if (!fm.fileExistsAtPath($(logPath))) fm.createFileAtPathContentsAttributes($(logPath), $.NSData.data, null);
            logHandle = $.NSFileHandle.fileHandleForWritingAtPath($(logPath));
            logHandle.seekToEndOfFile;
            task = $.NSTask.alloc.init;
            task.launchPath = $('/bin/bash');
            task.arguments = $([root + '/launcher/run-server.sh', '--start-browser']);
            task.currentDirectoryPath = $(server);
            task.standardOutput = logHandle; task.standardError = logHandle;
            task.standardInput = $.NSFileHandle.fileHandleWithNullDevice;
            task.launch;
        } catch (e) { task = null; alert(e.message || e); }
    }
    function stop(thenRestart, thenQuit) {
        restarting = thenRestart; quitting = thenQuit;
        if (alive()) task.terminate;
        else tick();
    }
    function tick() {
        if (task !== null && !alive()) {
            var exitCode = Number(task.terminationStatus);
            task = null;
            if (logHandle !== null) { logHandle.closeFile; logHandle = null; }
            if (!quitting && !restarting && exitCode !== 0) alert('HomeGenie stopped (exit ' + exitCode + '). Check the log from the menu.');
        }
        if (!alive() && restarting) { restarting = false; start(); }
        if (!alive() && quitting) { app.terminate(null); return; }
        state.title = $('HomeGenie — ' + (alive() ? text('running', 'Running') : text('stopped', 'Stopped')));
        startItem.enabled = !alive(); restartItem.enabled = alive(); stopItem.enabled = alive();
    }
    ObjC.registerSubclass({name:'HomeGenieMenuActions', methods:{
        'open:': {types:['void',['id']], implementation:function(){ if (!alive()) start(); else openUi(); }},
        'start:': {types:['void',['id']], implementation:function(){ start(); }},
        'restart:': {types:['void',['id']], implementation:function(){ stop(true,false); }},
        'stop:': {types:['void',['id']], implementation:function(){ stop(false,false); }},
        'logs:': {types:['void',['id']], implementation:function(){ $.NSWorkspace.sharedWorkspace.openURL($.NSURL.fileURLWithPath($(server + '/log'))); }},
        'quit:': {types:['void',['id']], implementation:function(){ stop(false,true); }},
        'tick:': {types:['void',['id']], implementation:function(){ tick(); }}
    }});
    var target = $.HomeGenieMenuActions.alloc.init;
    var menu = $.NSMenu.alloc.init;
    menu.autoenablesItems = false;
    function item(title, action) {
        var entry = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($(title), action, $(''));
        entry.target = target; menu.addItem(entry); return entry;
    }
    var state = item('HomeGenie', null); state.enabled = false;
    menu.addItem($.NSMenuItem.separatorItem);
    item(text('open', 'Open') + ' HomeGenie', 'open:');
    var startItem = item(text('start', 'Start'), 'start:');
    var restartItem = item(text('restart', 'Restart'), 'restart:');
    var stopItem = item(text('stop', 'Stop'), 'stop:');
    item(text('logs', 'Logs'), 'logs:');
    menu.addItem($.NSMenuItem.separatorItem);
    item(text('stop', 'Stop') + ' / ' + text('close', 'Quit'), 'quit:');
    var status = $.NSStatusBar.systemStatusBar.statusItemWithLength($.NSVariableStatusItemLength);
    var icon = $.NSImage.alloc.initWithContentsOfFile($(root + '/launcher/homegenie.png'));
    icon.size = $.NSMakeSize(20,20);
    status.button.image = icon; status.button.toolTip = $('HomeGenie'); status.menu = menu;
    var timer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(.75,target,'tick:',null,true);
    start(); tick(); app.run;
}
