Primary Outcomes

- A command interface on multiple devices letting me easily control agents and swarms working on multiple projects and tasks, with readily available context to aid me in running many work streams at once and jumping between the ones that require interaction
- Detailed advanced telemetry and logging for live analysis and diagnostics as well as system self improvement.
- A multi node network where a node may be a laptop, desktop, AWS server instance, repurposed smartphone. Each has an appropriate client to connect to the network and orchestrate agents and sub agents to perform appropriate tasks for the platform, working with the primary orchestrator. The primary orchestrator routes tasks and instructions / agent templates etc to a node that has availability and can meet the criteria. The aim is to distribute work and compute in parallel to speed up workstreams where it is appropriate and efficient to do so. Different nodes have different capabilities based on their hardware but also might have different servcies available (blender rendering, morpheus engine, GPUs, Local LLMs
- etc)
- A central orchestrator agent (Mycroft) who I work with, who has a templated personality be switched or can grow with history and the user's preferences. I want to use this system as a personal orchestrator in my home projects, where the primary agent I interact with will be called Mycroft. I also want to use it at work where myself, developers, marketers and staff and execs will interact with Klik, the emagineer character, as the primary agent. Klik handles all requests and prompts, and interacts with Sage who is the knowledgebase agent for everything from our brand voice and Klik's comminication style / voice to our product knowledgebase, roadmap, user data, processes and company handbook etc. In the future I want to be able to upgrade the capabilities of the system without necessarily resetting the memory or development of the primary orchestrator agent.
- Self improvement, from researching improvements to collating often used commands into skills or reusable tools which agents and models can be instructed to use in future so our token use and reliance on llms for simple tasks continues to go down. This includes various self assessments agent templates and long or periodically running agents that review history, run tests and work to identify issues and make improvements.
- Long running agents that can work off a todo list or a jira backlog, work independently to assemble the right sub-agents etc and execute ready-for-agent tickets, coming back with notifications when things are tested and working, keeping track of other agents working in the same areas and coordinating.
- Deep 3d visualisation allowing me to view every node and agent and subagent and task in a 3d universe, with detailed themed representations of ongoing work on nodes or agents etc.
- Have some assisted technology so i can voice control and choose to have messages read out using TTS when I need to go hands free
- receive notifications from the primary agent / orchestrator when i need to interact, or when things are ready for review or approval etc
- Multiple ways to quickly see the status of projects, tasks, agents, nodes etc to get an overview of all work or drill down onto what's happening, both in terms of looking over a plan or project roadmap / issues list and seeing the progress through it, and looking at current workloads and tasks, being able to see how long they've been running and estimates for completion.
- Deep 3d visualisation allowing me to view every node and agent and subagent and task in a 3d universe, with detailed themed representations of ongoing work on nodes or agents etc.
- Have some assisted technology so i can voice control and choose to have messages read out using TTS when I need to go hands free
- Token reduction and efficiency improvement  through tools and specialised agents for prompt and history analysis, detecting recurring or similar commands and scripts and turning them into reusable commands that agents are forced to use going forward instead of burning tokens to recreate
- All commands / tool use via wrappers we control which allow us to use deterministic controls for permission checking and safety.
- A stable of agents / agent templates with defined skills and settings etc to be used for specific purposes like coding, QA, penetration testing, architecture review, unit testing, adversarial checking of information, etc.
- The ability to have agents or sub agents on the same or different models performing adversarial and deterministic tests against another agent's work or information, to help improve answers and reduce hallucinations

# Control Surface
I want to open a familiar interface on my smartphone, tablet, desktop etc, where I can easily run  code or chat session, interacting with my primary agent or choosing to interact directly with claude code or equivalents.

I switch between a lot of running tasks and when I jump into the interface to respond to a notification or switch between agents/tasks/projects I need to be able to quickly regain context of the project, what tasks are happening, longer running maps or epics etc that tasks are a part of, timelines and estimates, summaries of ongoing work or issue etc, and then quickly jump to interacting with a prompt.

I should be able to get detailed visual overviews of running tasks and sessions, telemetry, session history etc and be able to drill down to fine detail whether on a session, task, project etc.

I want screens that help me prioritise what to do next and help me orient myself when I've been doing too much context shifting. Some screen or screens that give me a quick view of sessions or agents awaiting my response, differentiating between those and items that are ready for review or have issues. I want to see what's next in backlogs and long running pipelines

Where there are long running research or experimentation tasks like do deep dives into a topic or running benchmarks and tests against LLMs etc, I want to see overviews of where we're up to and what we know so far with indicators if we're not 100% sure of various things and what the upcoming steps might be if applicable.

I want text to speech and voice control. I need a high quality voice for TTS (preferably free) and it should be interchangeable in the final version.

As much as possible should be available on the smartphone but the primary usage will be on the desktop for heavy work and the 3d visualiser.

## Client Modes
I want to have a developer/god mode where the focus is on claude code style sessions and  orchestration and telemetry, and another chat mode that is simpler for staff and is aimed at chat directed interfaces to Klik and other tools in The Hub. Staff will use this interface to find company or product or brand data, generate images, spreadsheets, documents, presentations, videos etc using our tools and generators for things like Brickies or MOC builds and whatever else is needed. Thy will also use this interface to ask for analytics and sales data.

## Telemetry
Extremely detailed session and history logging and live telemetry, like they have in deepseek harness but more.
Uses:
- live overviews of what's happening now, on what nodes, agent and sub agent breakdown, types/templates, tasks, projects, times etc.
- detailed and complete session history, prompt history, errors, tool usage, scripts and commands, LLM responses etc.
- analysing this history for self improvement, prompt refinement, improving error outcomes, refining tools and commands, new research needs, system upgrades, user behaviour suggestions for efficiency or outcome improvement
- tracking changes to the system over time with reasons and sources
- tracking success rates and times and outcomes for various agents, projects, task types, nodes etc
- tying into grafana / prometheus setups
- analytics and long term data storage

## Visualisation
The 3d visualisation is a god mode view of the system, orchestrator, node network, agents, projects and tasks, activity etc. It should essentially be a forced directed graph in 3d space.
Graph Nodes should have configurable themed visualisation which support multiple LOds and modes, so they can work efficiently at distance but when up close have visualizations that impart more data.
The intent is feel of nebulae in space, the colours, density and distance allowing me to see at a glance levels of activity, scale, connections and traffic. I should be able to see projects and tasks projects as nodes in different colours, filter things out of the visualisation or switch between modes so I could be looking at all projects / tasks / workstreams, or seeing an overview of the whole node network that can drill down into the projects and tasks.
The 3d elements should work in such a way that the light and colour of graphnodes effects the look of the nebula as a whole from a distance, so I can visually see where a given graph node representing a device  is say a gold colour and looks like a large gas cloud as it contains many other nodes of different typs hence different colours, and how many or how large / dense / close they are will overall affect the look of it from a distance or as i zoom in.

I want to be able to see the connections between things, and if possible see pulses of traffic or activity along the nodes in one way or another that reflect real telemetry.

When I zoom fully into a graph node, I want to see it's data city. The data city is a theme for the graph node at close LODs that represents the various aspects, data, telemetry and activities of the graph node. For example if  graph node in the 3d visualiser represents a device node on the system node network, it might have representations of it's core client app, agent templates, running agents, running tasks, outstanding data or requests / notifications, sandboxes, commands, artifacts, output, queries, web requests etc. 

I want the effect of being able to become familiar with what various sized and shaped data buildings or other elements represent, so I could see something that looks like a warehouse with data scrolling down it that represents Amazon S3 or other remote storage that's blue and represents telemetry being logged, similar warehouses or appropriately themed or sized buildings to represent task or local data storage, maybe a monitoring / security output or devices to represent telmetry, factories or similar to represent task work. 

The data cities should be build to layout formulas, allowing them to grow in unique but familiar ish patterns, for example adding roads / monorails other transport routes to represent high traffic or movement of data etc. Different buildings should be able to represent subtly that whatever they represent is currently active vs an available capability, whether showing it via colours / glows / highlights to buildings or elements, or simulating traffic etc.

I am open to suggestions on how to achieve this performantly and how to at close up create the feel of seeing the state and capabilities and activity of whatever the graph node represents in an intuitive way where I start to recognise them from the buildings or layout etc, and get an overview of where activity is happening. At short distance I want to be able to see multiple data cities on the screen, perhaps with reduced detail but enough to make out major features. At a distance, I want to feel like I can navigate through deep space reviewing and orbiting and zooming in and out of the nebulae however I like.

# Orchestration
The primary agent should be responsible for or pass tasks to appropriate managers for determing the correct models to use, model parameters to send, which agents and configurations or skills to use, what node device has capability and permissions, and generally ensure we use maximum computing and parallelization power to achieve more faster, while also reducing costs via token cost improvemnt.

I want to be able to start a task or project and have Mycroft take care of everything based on skills, rules and preferences for things like how network nodes should be configured, how github repos should be created / managed, how to split up tasks, perform reviews, use adversarial agents, disseminate data, read and upkeep the system memory. 

It should keep me up to date with what's going on, manage what it can and provide me updates, continuously check important things like security, permissions for commands and requests, etc.

It should be able to handle multiple user accounts at once, allowing only the superuser to see the overall god view across everything while other users are more restricted to the agents / network nodes / projects they work on. It should sync any necessary data ongoing between devices and network nodes / memory.

The orchestrator should handle or pass to a manager for routing that can determine the best model / node / parameters etc for a given task.

## Queues
I want to be able to mark tickets "ready for agent" and have the system pick them up to start working on, running fixes or creating features and prototypes and ensuring there are no clashes with other work going on. 

Ideally i want it to be able to autonomously work through a series of tickets, get them all fixed or implemented so I can just keep tabs on what's in the current release, how things are going, any flags for specific testing needs. It should be able to do a bunch of testing, architecture checks, adversarial checks with other agents or models to ensure the highest possible chance of correct fixes, while flagging things that might need checking.

I also want to be able to throw things into queues for investigation or triage and have the systme come back with reports or suggestions, or depending on my settings per project / issue / etc it can determine if its a simple fix and just get on with it.

I want to be able to assign a list of research tasks, with the ability to add reaserch to a growing, connected knowledge base, recording trust scores, creating summaries, cross linking and analysing, so it can just go on in the background. This might include deep subject research, market or product research, or just gathering data to keep in my knowledgebase. For my personal system, I want to ensure everything the knowledgebase lerns is linked to anyting else we know that might be relevant. I have detailed criteria for this advanced knowledgebase for a later phase

I want to have separate queues of my lists of projects and ideas that the system can work through and ideate on, create plans or let me know of need to do a planning session, do necessary research and whatever it can to get to a point on its own where it either needs my input, or has everything it can from research and test spikes to prototypes or mockups in order to save me time and get as far as it can on its own, or run gauntlet style or whatever else works to try out designs or prototypes and report the results.

# Agents
I want recommendations on whether it's best to have specialist agents or generalists, whether they need skills and other settings / master prompts, whether to have them specialise as far as one agent per coding language or group them together.
Also want recommendations on how to configure orchestrators, agents and models to ensure we have control over how subagents are created etc.

Some agents need to run autonomously, or the orchestrator runs long running threads to execute different agents over time for things like working through a jira backlog of "ready for agent" tickets and fixing them / running tests, or larger research  / experiment queues.

I also want to be able to have a queue of personal project ideas that agents can keep working through in the background, tying into to common things like the design briefs ands style guides for emagineer, or the UI styles and architecture / app setups I want for all the small apps i'm trying to build. It should be able to analyse them to then come up with research and overviews and proposals based on what it makes of each project / task / note. I would then be able to review them and it could highlight where I need to brainstorm or use a wayfinder skill to create  proper map and answer questions.

# Commands
All commands run through a wrapper we control so that the model or claude code or whatever isn't allowed to make the final decision on permissions and we can add deterministic checks.

So for example is a model uses bash it would go through our bash wrapper which would include custom permission and safety checks. Sandboxes and Tool use permission would be set up by the orchestrators.

### Command Capture
LLMs frequently run the same or very similar commands in order to find data, transform text etc. I want the system to track these and be able to build or offer a local script or app that can perform the tasks and be flexible to cope with multiple scenarios. Going forward all agents/models would then somehow be forced to use that new command when looking to achieve the same thing, or add extra capability to it to achieve what's needed.
The aim is to have a growing library of commands and scripts to save tokens on having LLMS repeatedly building the same things while working.

# Nodes

## Memory

I want Mycroft to manage multiple forms of data storage, indexing, and retrieval, and i want recommendations on the best way to achieve the following outcomes:
- the system knows how to perform tasks or do certain things in a given repository without having to do new greps etc
- Code connections and change impact can be reviewed by agents and orchestrator and are kept up to date
- repo specific skills and configuration are maintained
- laws, rules, decisions and such whether it be "decided to change the starter tier name to emagineer" or a "rule" like "all screens must have the search at the bottom". I'm specifically wanting to both review decisions over history and avoid situations where I've specified something that should only apply to the current context when I said it but it's been recorded as a global rule going forward.
- Maintain design styles guide, brand guidelines, brand voice, look and feel information so users can get text copy of how Klik would say something, or generate an emagineer themed presentation, or generate high res renders of brickes, or look for analytic data
- Maintain product information, roadmap, feature data, deep dives, the company handbook, app guides so any agent can get the right data or voice or know where to look for something to base a mockup off.
- Keep track of operator preferences, personality adjustments, usage patterns etc.

### Documentation update
Should be able to have something check current documentation, and if it finds newer docs than what's in its training download the docs if possible or point to them if not, and ensure that going forward any agent or model looking for the same info knows to go there first before doing their own search or relying on their trained data. This is particularly important for things like interacting with APIs, app stores, third party platforms etc, or for providing instructions.


# Threads and the console

Added 2026-12-14. The operator's unit of work is a thread, not a session or a repo.

A thread is one line of the operator's thought: something being done ("add news to the app") or kept up ("catalogue upkeep"). It has a title, its own prompt history, and the sessions that do its work. Projects and repos are independent of threads and of each other: a project is a body of work that may span several repos or one, several projects may use the same repo, and a thread may touch several projects over its life. The operator does not start sessions, make worktrees or pick repos; a thread uses them.

- **Title.** Mycroft names a thread once, from the prompt that started it. After that only the operator changes it.
- **State is worked out, never set.** Needs you (a session is waiting on the operator, or a prompt could not be handed over), running, idle, not started (it holds only notes), stale, done. A standing thread never goes stale.
- **One prompt line.** With one thread in focus, a line typed is for that thread and the up and down arrows walk that thread's history. With none or several in focus it is the general line to Mycroft: a plain line starts a new thread. Prefixes say what a line is without leaving the keyboard: `/note` files it, `/later` queues it, `/new` starts a thread, `@name` addresses one, `/title`, `/project`, `/done`, `/reopen`, `/go`.
- **What starts work.** A prompt, and nothing else. A note is filed and a queued line waits for `/go`. When note triage is built, it may start read-only work (research, a drafted plan or ticket) on its own; coding, devops, creating and building stay held until the operator says so. Backlog processing will later decide whether a ticket or bug is ready for an agent and go ahead with it.
- **The console** is a full-screen screen of its own, apart from the admin screens: threads on the left in order of how pressing they are, what was said in the middle (several threads side by side when wanted), the thread's project, sessions and anything waiting on the operator on the right, and the prompt fixed at the bottom. Everything is reachable from the keyboard. Nothing is kept in the page: threads and history are the server's, the selection is in the address, and an unsent line is kept per thread in the browser.

As built on 2026-12-14: the Thread and ThreadEntry records; sessions carry the thread they work for; the console at `/console` (the app now opens on it) and the prompt-line commands above. A new thread is named and filed under a project by the same small model the router's judge uses; when it cannot tell the project, the thread waits and says so, and `/project` sends it on. A thread's prompt goes to its running session, or starts one in the project's first folder. Used for real: two threads started from typed lines, a follow-up prompt, a rename, notes, a queued line sent on, two threads side by side, a thread closed, and a start that Claude Code refused (an untrusted folder) shown as waiting on the operator.

**Where a thread works.** Each thread has a folder of its own under one root Mycroft owns on the machine (`~/.mycroft/workspaces/t<id>/`), and its session is started in that folder. The folder is a plain one, not a repo. A thread needs no project: without one it starts in the empty folder. A project only says which repo to bring in to begin with. A repo is never worked in directly: the thread gets its own worktree of it inside its folder (`t<id>/<repo>/`), on a branch `mycroft/t<id>-<name>` made from the remote's default branch, and the session is told where it is, to read that repo's `CLAUDE.md`, and to leave the operator's checkout alone. So no thread touches the operator's working tree or another thread's.

Starting in the plain folder is what settles Claude Code's workspace trust once per machine. Tried on 2026-12-15 with Claude Code 2.1.346, under a trusted folder: a session started in a plain folder holding a worktree of an untrusted repo with no prompt; started inside that worktree it was refused; given the worktree with `--add-dir` it was refused. Claude Code's documentation says the same: a worktree's trust follows the repo's main checkout. The operator trusts the root once by running `claude` in it. The cost of not starting inside the repo is that Claude Code does not load the repo's own `CLAUDE.md`, settings, hooks and skills at start; the session is told to read `CLAUDE.md`, and the rest is to come from the project's kit. A session gets any further repo by tool: `list_repos` names the repos and folders Mycroft knows on the machine (today, every project folder), and `bring_repo` puts a worktree of one into the thread's folder on the thread's branch, on request, since it changes nothing of the operator's. Tried on 2026-12-15 end to end under a trusted root: a thread started in its folder with one repo, and brought in a second by tool. Setting a machine up is one command, `pnpm node:setup`: it checks Claude Code is installed and logged in, makes the workspace root, checks the node's address, token and plugin, and says what is missing. Run with `--trust` by the operator, it also writes the `hasTrustDialogAccepted` entry for the workspace root in `~/.claude.json` (the documented way, keeping a copy of the file). Not yet tried: whether a background session honours an entry written that way. Logging Claude Code in stays a step for a person, once per machine.

Agreed on 2026-12-15: sessions are not run in Claude Code's auto mode as the control. Each session gets settings written for it at launch from presets Mycroft holds (allow rules for its thread folder), and every other permission request goes to Mycroft, where a policy step allows, denies or holds it for the operator. The presets and the policy step are not built; today each request waits for the operator. When node infrastructure is built, a node uses a real sandbox where it fits (an operating system mechanism, a virtual machine or a container), with the thread folder as what is put inside it.

**Threads that split (built 2026-12-15).** Work drifts: a thread on completing a data model turns into testing match speed, then into building test screens, then into a change to Hodor, and the first line of work is left behind. A thread can now split out of another. The new thread records the thread it came from (`parent_id`), the words that caused the split (`splitFrom`), who made it (`splitBy`: the operator by command, the operator taking a suggestion, or a session) and one of two relations: `blocking`, where the parent cannot be finished until it is, or `aside`, where the parent only gave rise to it.

How a split is made. `/split text` makes a thread the one in focus waits on and `/aside text` one it does not; either word alone, on a split thread, changes its relation. While a prompt is being typed for a thread, the console sends the draft when typing pauses and a small model (the one that titles threads) says whether it is the same work, the same work grown past its title, or different work. Different work shows as one line above the prompt naming the new thread; Tab takes it, Esc leaves it, and typing on ignores it. Taking it moves the operator and the unsent line into the new thread, with any earlier prompts the check said belonged to the new work carried over as notes. Grown work shows as a suggested new name. The check never holds a prompt up: a line sent before it answers goes where it was typed. A session can also call `propose_split` when it sees its work leaving the thread's scope; that shows as the same one line, and taking it starts the new thread with the prompt the session wrote. Nothing is ever split or renamed without the operator.

What the sessions are told. A split thread's session starts with a handover: the thread it came from, what caused the split, whether that thread waits, what was asked there, and what was carried over. When the parent waits, or asks it had already been given have moved, its running session is told so and told to carry on with what does not depend on the split. Closing a split thread its parent waits on sends its last report to the parent's session. `/done` on a thread that still waits on an open split is refused with their names; `/done anyway` closes it. When a waited-on thread brings in a repo its parent already has, its branch starts from the parent's branch as committed; an aside starts from the default branch.

What is kept, and why. Every suggestion is a record (`ThreadNudge`) with what was being typed and what became of it: taken, ignored (the line was sent where it was), dismissed, or withdrawn by Mycroft when a later look no longer supported it. The check is shown the operator's latest answers each time, so the line it draws moves toward theirs. This is the first thing Mycroft keeps about how one operator works; other behaviour tuned per operator should be kept the same way, as records of what was offered and what they did. The pacing figures (how long typing pauses before a look, how much a draft must change, six words minimum, ten quiet minutes after a no) are placeholders to be replaced from this record.

What is shown. In the console's list a split thread sits indented under its parent with a mark for waited-on or aside, and a tree is placed by the most pressing state anywhere in it. A thread's header names what it split out of; the side panel lists what it waits on and its asides; the transcript notes each split and each close. `/console/tree` charts every thread with its splits, the sessions working for each, and the sub-agents each session started (read from Claude Code's sub-agent hooks, which the plugin now sends), and redraws as things change. The tree is served as a flat graph of nodes (thread, session, sub-agent) and links (split, works for, spawned, messaged) at `GET /console/tree` so the same feed can drive the drawn and 3D views.

Toward the 3D view (wanted, not built; said 2026-12-15): threads branching from one another, agents triggering and messaging, a thread followed down to the commands issued from it, and lines or pulses running to the services, repos, nodes and sessions being touched. The graph feed has no nodes yet for commands, services, repos or nodes, and it is fetched whole on each change; the 3D view needs those node kinds and a stream of events (a tool call, a message, a deploy) to animate. Tool calls are recorded (below) but are not yet nodes in the graph.

Sub-agents and commands from any model (rule set 2026-12-15). Wherever a model or harness can report its sub-agents and tool calls, Mycroft records them the same way and shows them under the session that made them. Where one reports nothing, that session is as far down as it can be followed, unless the session or model gives more some other way. Today: Claude Code reports both by hook (every tool call is sent in the background, so recording never holds a session up, and its input is kept cut to 500 characters); Mycroft's own harness for other models logs every tool call with how long it took and whether it failed, and has no sub-agents to report. Both are read into one shape; the tree counts them per session and sub-agent and lists the latest hundred on request (`GET /console/tree/commands`). Claude Code's hook fires as a call starts, so how a call ended is not recorded for it. A new source either records the same events or is read into the same shape in `threadTree.service.ts`.

Mycroft's own threads (rule set and built 2026-12-16). Everything Mycroft does by itself is kept the way the operator's work is: as threads. Mycroft has standing threads of its own ("Watching what is typed", "Running sessions and carrying messages", "Arranging threads and workspaces", "Choosing models", "Other work"), made the first time they are needed and marked as Mycroft's (`thread.owner`). Each thing it does is one recorded action (`OrchestratorAction`) on one of them: what was done in a line, how long it took, whether it failed, and the operator's thread it was done for. Recorded today: looking at a draft for a split (every look, with its verdict), naming a new thread, starting a session, carrying a message to a session (and how it was delivered), telling a thread's session something, splitting a thread, making a thread's folder ready with a repo, and choosing a model. Recording never stops the work it describes. Not yet recorded, because they go through older code paths: deployments, secret use, work requests between projects, approvals, repo set-up answers. Not yet built at all, and to be recorded the same way when they are: work with nodes, messages relayed to outside services, and work with databases and the knowledge base. The rule for new code is in `packages/domain/src/orchestrator/own.ts`: background work records itself through `own()` or `noteOwn()`, and a kind of work that fits no existing thread gets one.

Mycroft's threads are hidden by default. One setting per operator (`threads.showMycroft`, kept on the server so it is the same on every device) shows them, switched from the header of the console and of the tree, and every place that lists threads must honour it. Shown, they appear in the console's list with a mark, can be focused to read what was done (nothing can be typed into them), and appear in the tree with a count that opens the list of actions and a line to each thread they worked for (`acted_on` links in the graph feed).

Levels, and what a card shows (asked for and built 2026-12-16). Wherever threads are listed, one setting per operator (`threads.depth`) says how far down they are opened: threads only; then the sessions working for each, and under Mycroft's own threads each thing it did; then sub-agents; then tool calls. It sits in the header of the console and of the tree beside the switch for Mycroft's threads, and both apply together. The graph feed now carries Mycroft's actions (the latest 30 per thread) and the latest five tool calls of each session and sub-agent as nodes of their own, so the list, the tree and a later spatial view read the same thing. A thread's card shows what it runs on: the model and effort its session reports (kept from the session's own hook payloads, so it is what the session says it got, not what was asked for), the node (the server's own machine name until sessions carry a machine), its project, and the command it is running while it works. The same line is on sessions in the tree.

The threads screen is cards, not a log (asked for and built 2026-12-16). What the operator watches for is the shape of the work as it grows: a new thing starts, other threads or agents start as it is broken down or needs research or feedback, the work itself begins. So `/console/tree` (linked as "Threads") draws every thread as a card with a coloured state bar, an icon that pulses while it works, what it is doing in a line, and chips for what it runs on. The session working for a thread is a card inside it; that session's sub-agents are chips inside the session; a thread that split out is its own card nested beneath its parent. A card that has just appeared draws the eye once. In the console's list the same session cards sit under each thread when it is opened past threads. The line-by-line record (each message carried, each instruction sent, each tool call) is kept for looking back and for the later visualisation of traffic between threads and nodes, and is only shown behind a count. Mycroft's own threads are standing cards to one side: each shows the last thing it did, which draws the eye every time it does something new, the threads it last set work off for, and counts by kind. When work with the knowledge base or outside services is built, it shows the same way: the standing card marks it, and anything it starts appears as a card.

Sessions that are finished are put to sleep (asked for and built 2026-12-16). A session that has finished its turn, with nothing waiting on it, has its process stopped after 20 seconds (a placeholder) and its card fades from view over a few seconds. This applies only to a session working for a thread that another session proposed. The operator's rule is that nothing they initiated is ever closed automatically: a thread they started, split or took from a suggestion keeps its session until they end it, and no thread of any kind is closed automatically. A session is held, and so left alone, while its thread waits on an open split, while something it proposed is waiting on the operator, while it is waiting for a reply, or while it needs the operator. A thread another session proposed is also finished by Mycroft: when its session has reported its result and is put to sleep, the thread is closed, which sends the result to a thread that waited on it without the operator doing anything. On the threads screen a closed thread's card fades and gives up its room; it keeps one line only while something that split out of it is still open, and stays reachable in the console's list under Done. Asleep is not gone: the session reads as asleep, and the next thing sent to its thread starts it again from its own conversation, which costs the same restart an idle session already needed.

A model per thread (built 2026-12-16). `/model name` sets the model a thread's next session starts on, by its name in the catalogue. A thread split out of another starts on its parent's unless told otherwise, and a session calling `propose_split` can ask for a different model for that part of the work. A new thread started through the API can name its model; the console's plain prompt cannot yet, so a thread typed there starts on the default until `/model` is said.

A run-through that can be watched: `node scripts/thread-run.mjs <token-file>` drives the control API through a larger task (two sub-agents at once, an outside fetch, a split the session proposes on another model, a split a sub-agent proposes, a split from a drifting draft, a split by command, closing and results coming back) and checks the graph at the end. It waits by asking the server what has happened, not by sleeping.

Not built for splitting: merging a finished waited-on thread's branch back into its parent's; suggesting a split from a session's replies rather than the operator's typing; a screen for tuning the check or reading its record beyond the plain record list at `/threadNudges`.

Not built: note triage and any work started from a note; a `mycroft` terminal command for capture; installing dependencies and bringing untracked files such as `.env` into a new worktree (the session is told they are missing); removing a thread's worktrees when it is closed; warnings when two threads touch the same files; work in one thread that waits on another thread or a release; ranking beyond state then latest activity (stale is a placeholder of seven days); rendering of a session's reply as formatted text; answering a permission request from the console itself (it links to the board); a layout for a phone; the visualisations; a desktop wrapper (wanted for a capture key that works from anywhere, native alerts and the offline copy).

# Records, playbooks, deployments and decisions

Added 2026-12-13.

- **One provider per concept.** Code talks to one provider for a concept (secrets, deployments, file storage) the same way every time; the varieties underneath are adapters, chosen by settings or the situation.
- **Reference data are records.** Organisations, services and environments are records with admin screens under Admin. Wherever another record uses one, the field picks an existing one or adds a new one in place; when the new record needs more than a name, its form opens in a dialog.
- **Playbooks.** A playbook is an instruction part of kind `playbook`, optionally tied to a service and an environment, that says how a thing is done (a deployment, a dev process, a third-party service). Any session of the project may read its playbooks. A session never edits one: it proposes a new playbook or a change, the operator sees the text in force beside the proposed text, and a yes writes it. The operator edits them directly.
- **Deployments.** Mycroft runs deployments. A deploy target is a record (project, environment, adapter, settings, playbook); the adapters are `releaseScript` (the emagineer-core release path), `script` and `ansible`. An adapter writes a plan of ordered steps naming the secrets each needs; the provider runs the plan, gives a secret only to the steps that name it, and keeps it out of the log. A session asks with `request_deploy`; an environment that needs approval holds the request for the operator. Only the `script` adapter has run for real.
- **Ansible** brings machines to a known state (app boxes, CI runners) and is not used for app deploys; OpenTofu stays for cloud resources. `ops/ansible/` holds the roles and playbooks, tried on a throwaway Ubuntu machine. It is not tied to the homelab's own playbooks.
- **Decision log.** Sessions record decisions (architecture, rule, product, process, assumption) with `record_decision`. A decision stands unreviewed until the operator confirms it, marks it wrong or marks it superseded. There is one log across every project, filtered by project, review and kind. Existing ADRs are not imported.
- **Access is brokered.** The operator does not grant access project by project or organisation by organisation. A session asks for an action or for information with a tool; Mycroft holds the credentials, checks the policy for that action centrally, and does it. Deployments work this way. GitHub does not yet: a GitHub gateway is the next thing to build, and it only becomes the sole route once sessions run in sandboxes without the operator's own credentials. `run_with_secret` and the organisation and project scope on secrets are the interim model.
- **CI cost.** Whether GitHub Actions or our own runners are cheaper for continuous testing is to be measured; a runner role exists and has not been registered against a repo.

# Operations: secrets, connections, environments and project kits

Added 2026-12-11 from a survey of how the emagineer repos were set up for agents on styx. The aim is that a session started by Mycroft can do everything a session on styx could do (reach Sentry, the app stores and customer.io, deploy the legacy webservices to Heroku, run Unity builds, control the core test and production servers) without that ability living in one laptop's dotfiles.

## What styx has today

Each of these is real and in use; none of it is managed.

- **Agent setup per repo.** `CLAUDE.md`, `AGENTS.md`, `CONTEXT.md`, `docs/agents/`, between 16 and 42 skills in `.claude/skills`, sub-agent definitions (emagineerRN), hooks (emagineer-unity-client runs six), plugins, and MCP servers (Unity, Figma, Mobbin, GitNexus, Blender, Expo).
- **Permission rules per repo,** as allow lists in `.claude/settings.local.json`: 18 in core, 75 in webservices, 181 in RN. These are where the real powers sit. Core may `ssh` to the hub servers, run `tofu apply` and `git push origin main:prod`. Webservices may use `heroku`, `aws s3` and `psql`. RN may use `eas`, `adb`, `xcodebuild` and `xcrun`.
- **Credentials in files.** Service keys in `.env` files (OpenAI, Gemini, Jira, ClickUp, BrickLink, customer.io, Mailchimp, Klaviyo, S3, SES, a GitHub App key). AWS profiles for emagineer and Magic Industries. SSH keys for the hub's production and test servers, Lab1 and a Unity staging deploy key. A Heroku login in `.netrc`. Apple signing certificates, provisioning profiles and an App Store Connect key. Firebase and Google service-account files.
- **Toolchains.** `heroku`, `aws`, `gh`, `eas`, `expo`, `psql`, `xcodebuild`, `tofu`, `docker`, `kubectl`, and three Unity editor versions.

Sentry and Unity Cloud were reached with credentials in `.env` files (`SENTRY_DSN`; `UNITY_BUILD_API_KEY_ID` and `UNITY_BUILD_API_SECRET`), and the agents called those services directly. A DSN only lets an app send events, so reading Sentry issues needs a separate token.

## Secrets

Each Mycroft instance has its own secrets store. Mycroft's and Klik's never share one, and a secret never crosses from one instance to the other.

- A secret is a named value or a file (a key, a certificate, a service-account file), held encrypted, and belonging to an organisation and optionally a project and an environment.
- A session never holds a secret it was not granted. A grant says which secret, for which project or run, and for how long.
- Wherever possible the model never sees the value. Mycroft's own command wrapper uses the secret on the session's behalf (it runs the deploy, makes the API call) and gives back the result. Where a tool must have it, the value is placed in that one process's environment for that one run, on the node, and removed afterwards.
- No `.env` file is kept in a repository folder. A node asks for what a run needs when the run starts.
- Every use is recorded: which secret, which session, which command, when.
- The store is part of what syncs to ursa for offline work, and stays encrypted in the copy.

### Secrets provider

Where the values are kept is switchable, in the usual Hodor way: one secrets provider, several adapters, chosen in configuration and never at the call site.

- Mycroft always keeps the record of a secret itself: its name, what it is for, its scope, its access level, who was granted it and every use. The adapter is asked only to store, fetch and delete a value by a reference.
- Adapters planned: a built-in one (values encrypted in Mycroft's own database), Infisical, and Vaultwarden. The homelab that runs Infisical and Vaultwarden is offline, so the built-in adapter comes first and the others are added when there is something to test them against.
- Each secret records which adapter holds it, so an instance can use more than one at once, and a secret can be moved from one adapter to another without anything that uses it changing.
- An adapter says what it can do beyond the basics (keep versions, rotate, issue short-lived values), and Mycroft uses those where they exist.

### Access levels and least privilege

Mycroft holds more than one credential for a service where the service allows it: for example a read-only customer.io key, and one or more keys that can write, each as narrow as the service can make it. `docs/access/` records, per service, which levels the service really supports and how each credential is made.

- A secret has a level: read, write (there may be several kinds of write), or admin.
- A session is handed the lowest level that does the job. Read is the default. A kit may grant more for a project; an agent template or a single run may be given less.
- Access is given when a session, sandbox or node is started, from its project's kit, or later on request.
- Where a service can issue short-lived credentials (AWS roles, GitHub App tokens), Mycroft holds the long-lived one and gives sessions only short-lived ones.

### Escalation

A request for more than a session was started with is an escalation: a higher level of a secret, a connection its project does not have, a production environment, or a permission outside its kit. Every escalation is recorded (who asked, for what, the reason given, what was decided and by whom) and raises an alert to the operator, whether it is then allowed, denied, or allowed automatically by a rule. A session that keeps asking is shown as such.

As built on 2026-12-13: alerts go through a provider with switchable channels (`MYCROFT_ALERTS`). Two channels exist, the server's log and a notification on the Mac Mycroft runs on; neither reaches a phone. Alerts are raised when a session asks for a secret, when a session asks another project for work and when that work ends (unless the target project has alerts turned off), and when a background session is blocked on a permission. Still to do: a channel that reaches a phone, a record of each alert sent, and showing a session that keeps asking.

## Connections

A connection is Mycroft's record of one outside service an agent may use: what it is, which secret it uses, how it is reached (a CLI, an MCP server, or an API), and which actions are allowed through it. The survey gives the starting list: GitHub, Jira, ClickUp, Heroku, AWS (per organisation), the hub servers over SSH, OpenTofu, Expo/EAS, App Store Connect, Google Play and Firebase, customer.io, Mailchimp, Klaviyo, Sentry, Unity and Unity Cloud, Figma, BrickLink.

As built on 2026-12-13: a connection records the service, how it is reached (a command and the environment variable its credential goes in) and notes on using it. Its credentials are the secrets recorded for the same service. A session sees the connections of its organisation or project with the `list_connections` tool, asks for a credential, and runs the command through `run_with_secret`; command-line tools Mycroft installs live in `~/.mycroft/tools/bin`, which is put first on that command's path. Customer.io and Sentry are recorded. Not built: MCP and API kinds beyond the record, short-lived credentials, a per-connection list of allowed actions, and a project listing its connections one by one.

A project lists the connections it uses. A session gets only the connections of its project, cut down further by the permissions of the agent or the run.

## Environments

The usual ladder is: local development; a test server; staging, which mirrors production and is kept unchanged while user acceptance tests run (staging is optional); then production. A project declares which of these it has and, for each, what deploying or operating it means: the command or pipeline, the connection it goes through, and who or what may run it. Anything that changes production always asks, through the same approvals queue as a session's permission requests, whatever mode the session is in. Staging refuses changes while it is marked as frozen for acceptance tests. Secrets and connections are scoped to an environment, so a session working on the test server holds nothing that reaches production.

## Project kits

The agent docs, skills, sub-agent definitions, hooks, MCP servers and permission rules a project needs are kept by Mycroft as that project's kit, in versions, and applied to whichever node or sandbox a session lands on. The setup on styx is the seed for each kit, after a clean-up: the allow lists there grew one approval at a time and include one-off commands, and several skills are duplicated across repos.

A kit is where fine-grained permissions live: a kit grants a session what it may do, and an agent template or a single run may be given less.

### Instructions are assembled, not kept in the repo

The rules an agent works under are held in Mycroft as separate parts, each with versions, and put together for each session when it starts:

1. the instance's own rules (how any agent here behaves);
2. the organisation's rules (emagineer, Magic Industries);
3. the rules for the type of repo (a Hodor app's constitution, a Unity project, an Expo app);
4. the project's rules and domain notes;
5. the role or agent template (reviewer, implementer, release);
6. anything added for this one run.

Skills, hooks, MCP servers and permission rules are parts in the same way. A session is given the assembled result through its harness at start, and can ask Mycroft for a further part (a skill, a rule) while it runs; nothing is written into the repo for this. Mycroft records which version of each part a session ran with.

The repos are then cleaned: `CLAUDE.md`, `AGENTS.md`, `CONTEXT.md`, `docs/agents/`, `.claude/skills`, hooks and local allow lists are taken into Mycroft as parts (after removing duplicates and one-off entries) and removed from the repo. What stays in a repo is what people and build tools need whether or not an agent is present: the README, how to build and test, and the code's own documentation. For anyone working in a repo without Mycroft, Mycroft can write out the assembled rules as a file marked as generated.

How each harness takes the assembled parts, as built and tested on 2026-12-13:

- Mycroft's own harness adds them to the prompt it builds.
- A Claude Code session that Mycroft starts or restarts is given them in a file added to the end of its system prompt (`--append-system-prompt-file`), written under `~/.mycroft/rules/`, outside any repo. A test session answered correctly from a rule given this way.
- The bridge plugin's session-start hook does not carry them: about 20,000 characters sent that way reached the model cut off after roughly the first 10,000. The hook is kept only for sessions Mycroft did not start: short rules go in full, and longer ones are replaced by an instruction to read them through the `list_parts` and `get_part` tools.
- Skills and agent definitions are listed by name and read with `get_part`. They are not yet installed as Claude Code's own skills or sub-agents, and a skill's other files (scripts, references) are not taken. Hooks, MCP servers and permission rules are not parts yet.

A project is switched to this with its `assemblesInstructions` setting, which stays off while the rules are still in the repo's own files, so that a session is not given them twice.

## Work that crosses repos

On styx a session that needed a change in another repo wrote a ticket into that repo, the owner then switched sessions to have it picked up, and the answer came back as another ticket. Mycroft carries this itself.

A work request is a record: which session asked, for which project, what is wanted and why, its state, and the result. Mycroft routes it to a session of the target project (starting one if none is running), and when that work is done the result goes back to the session that asked, which carries on. A session never edits another project's repo to get this done.

Each project has a policy for requests made of it: done on request, or held for the operator's permission first. Each project also has an alert setting: whether the operator is told of requests made of it, and of changes made to it (for example a new release of hodor or hodor-registry). Both are part of the wider logging and telemetry configuration, by project and by repo.

As built on 2026-12-13: sessions ask with `request_work` and the worker reports with `finish_work`; a project's `requestsNeedApproval` (on by default) holds requests for the operator on the board; `alertsOnRequests` (on by default) and `alertsOnChanges` (off by default) choose what the operator is alerted of. A scheduled job reads the remote of each project that has `alertsOnChanges` set and alerts on new commits on its main branch and on new tags; it is on for hodor and hodor-registry. A round trip was run with real sessions: asked, held, allowed, done in the other project, result returned to the asker. The operator can also ask a project for work from the console ("Ask for work" on the Work requests screen); that is not held, and its result is shown in the list and alerted. Not built: sending a request to a session already running in the target project (a new one is always started, in the project's own folder, not a separate worktree), queueing when the target is busy, and any setting finer than the three per-project switches.

## Repo set-up recipes

Mycroft knows how to make a checkout runnable. It recognises the type of a repo from its files (`package.json` and its lockfile, `src-tauri/`, `Gemfile`, `ProjectSettings/`, `app.json` with Expo, `pyproject.toml`, Gradle files), and each type has one set-up routine: which toolchain and version, how to install dependencies, which services to start, which secrets to ask for, and how to check that it worked. A project's kit holds only its exceptions. `docs/repo-setup.md` is the survey of the current repos that the recipes start from.

As built on 2026-12-13: the routines are in code (`repoType/recipe.ts`), worked out from a folder's files, and `repoType/machineTools.ts` looks for the tools they name on the machine Mycroft runs on. `scripts/repo-setup.ts` reports, for every project folder, what it needs and what is missing; a session gets the same for its own folder with the `repo_setup` tool. Mycroft reports and does not install anything. A project's own exceptions (the survey lists them) are not in the recipes yet, and a machine's tools are looked for on demand, not stored on its record.

A recipe needs things of a node (a Rust toolchain for Tauri, a Unity editor version, Xcode), which is matched against the node's reported capabilities below.

## Node capabilities

A node reports the toolchains it has (which Unity editors, Xcode, the Android SDK, Blender, a GPU) and the devices attached to it. The router only sends work to a node that has what the work needs, so a Unity build goes to a node with the right editor version.

## Order of work

Where each step stands on 2026-12-14. "Built" means merged and used at least once for real; what each still lacks is said in its own section above.

1. **Built.** The secrets provider with the built-in adapter, the record of each secret with its level and scope, grants, and the usage log.
2. **Partly built.** Escalation records and alerts: requests for secrets and for work are recorded and alerted, on this Mac only. No channel reaches a phone, and connections, production environments and permissions outside a kit are not yet escalations.
3. **Partly built.** Parts and their assembly for a session: built, and the four main emagineer repos' rules, notes, skills and agent definitions are taken in as parts. Not done: hooks, MCP servers and permission rules as parts; skills installed as Claude Code's own; the repos cleaned (no project has `assemblesInstructions` on yet).
4. **Partly built.** Repo set-up recipes: the routines and the check of what a machine lacks are built. Projects' own exceptions are not in them, and nothing is installed by Mycroft.
5. **Built.** Work requests between projects, with each project's policy and alert setting, and alerts on changes to watched repos.
6. **Started.** Connections: the record and the session tools are built; Customer.io and Sentry are recorded. GitHub, the hub servers, Heroku, AWS and EAS are not, and no short-lived credentials are issued.
7. **Partly built.** Environments are records, and a deployment to one that needs approval is held. Nothing else is gated by environment yet.
8. **Not started.** Node capabilities and devices (a machine's tools are looked for on demand, for the set-up report only).
9. **Not started.** The Infisical and Vaultwarden adapters, when the homelab is back.
10. **Built, first pass (2026-12-14).** Threads and the console. Next: note triage, the terminal command, worktrees per thread.
11. **Partly built.** Deployments by Mycroft: the provider, three adapters and held requests are built; the emagineer-core test target is recorded and has not been run.
12. **Built.** Playbooks with proposed changes, the decision log, and the admin records.
13. **Not started.** The GitHub gateway.
