## Binding checks
Check boundModules is a role map, never an array. Match each getBoundModule('lamp') to boundModules.lamp even if its label differs. Use the supplied defaultModule, never a choice number. For dimmers read Status.Level for both rendering and toggling. Check the initial render, subscription and command target refer to the same device.
