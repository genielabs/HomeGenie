- kind=program: language is csharp/python/javascript; automation contains action=create/update, program_id (empty for create, exact existing ID for update), name, setup, complete main and optional context. The host creates or updates, compiles and enables/restores the previous enabled state through the shared executor.
Use server.scripting for implementation details, api.index to discover APIs, and server.orchestration only for background coordination. Never modify a different program during repair.
#use-kb homegenie-genie/references/author-program-rules.md
