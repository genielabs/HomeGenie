# Run once

For one future action, append /once-in/SECONDS or /once-at/YYYY-MM-DDTHH:mm to the exact command route. Supported actions: Control.On, Control.Off, Control.Toggle (invert at execution), Programs.Run. For the same action at the same time on several devices, put one command per device on consecutive lines. Repeat the identical time suffix to group them in one schedule. For example, append /once-in/300 for a five-minute delay. For calendar dates, use the supplied current time and the server time zone. Ask if the target or time is unclear. Describe each action in the user's language, e.g. "Spegni" for an Italian request to turn something off. Leave out device names, dates and times. Use the same description on every line for commands that belong to the same schedule.

For a structured device response, add a `scheduleDescriptions` array with one string for each entry in `commands`, in the same order. Use an empty string for a command that runs immediately. If you output commands in an `api-call` block, put the same JSON array in a separate block labeled `schedule-descriptions`. For two scheduled turn-off commands and one immediate command, the descriptions for an Italian request are:

```schedule-descriptions
["Spegni", "Spegni", ""]
```

In your reply, say what you are scheduling. HomeGenie adds the exact saved time. The scheduler runs on minute boundaries.

# Recurring routines

For recurring times use search_knowledge with automation.enhanced-crontab, automation.scheduler-actions or server.scheduling. Daily sunset + 30 minutes is @SolarTimes.Sunset+30. Check conditions at execution. Without a scheduling tool, propose the rule and action as unsaved. Never run it now or substitute a one-time command. Keep explanations and previews read-only.
