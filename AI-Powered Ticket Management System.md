# AI-Powered Ticket Management System

## Problem

We receive hundreds of support emails daily. Our agents manually read, classify, and respond to each ticket, which is slow and leads to impersonal, canned responses.

## Solution

Build a ticket management system that uses AI to automatically classify, respond to, and route support tickets, delivering faster, more personalized responses to students while freeing up agents for complex issues.

## Features

- Receive tickets via email, web form, and chat, and create tickets
- Auto-generate human-friendly draft responses using a knowledge base (agent must review/approve before sending)
- Ticket list with filtering and sorting
- Ticket detail view
- AI-powered ticket classification (tags/categorizes; agent manually assigns to self/team)
- AI summaries
- AI-suggested replies
- Priority levels and SLA tracking (due-by timers, overdue alerts)
- User management with roles: **admin** (manages users, audits KB, configures categories/SLAs) and **agent** (works tickets, approves AI drafts)
- Dashboard to view and manage all tickets

## Decisions

- **AI autonomy:** Draft-only. AI never sends a reply unsupervised; an agent always reviews/edits/approves first.
- **Intake channels:** Email, web form, and chat widget all feed the same ticket queue.
- **Knowledge base:** Derived from past resolved tickets rather than authored articles. All resolved tickets are usable for retrieval, with admins able to periodically audit and exclude bad ones from the pool (hybrid quality control, not per-ticket approval).
- **Routing:** AI tags/classifies only; a human picks up and assigns the ticket. No auto-assignment in v1.
- **Student context:** Tickets link to student identity via direct DB access to the SIS (read access to an existing student database, not an API integration).
- **Priority/SLA:** In scope for v1.
- **Out of scope for v1:** Attachments, multilingual support.

## Open questions / gaps still to resolve

- **SIS database specifics:** which database/schema, what tables/fields are needed (student ID, enrollment status, program), and who owns/grants read access to it.
- **Multi-channel build cost:** web form and chat widget are each their own UI/infra surface, not just an email parser — confirm this is intended v1 scope vs. a phased rollout (email first, then web/chat).
- **KB audit workflow:** who is the admin doing the periodic review, how often, and what's the mechanism for excluding a ticket from the retrieval pool (flag/archive vs. delete)?
- **Ticket lifecycle states:** exact status set (e.g. open / in progress / waiting on student / resolved / escalated) and what triggers each transition.
- **Escalation path:** when a draft reply isn't good enough or SLA is breached, what happens — reassign, notify a supervisor, auto-escalate priority?
- **Threading:** how follow-up emails/replies on an existing ticket are matched back to it (especially across channels — e.g. a student emails after opening a web ticket).
- **Audit trail:** logging of AI-drafted vs. agent-edited-vs-sent text, for QA and to improve the KB retrieval over time.
- **Data privacy:** since this links to student records, what compliance requirements apply (e.g. FERPA) and how that constrains storage/logging of ticket content.

## Technical Design

See [tech-stack.md](tech-stack.md) for the full technical design: stack, architecture overview, data model, ER diagram, roles/permissions enforcement, and open technical decisions.

See [implementation-plan.md](implementation-plan.md) for the phased task breakdown.
