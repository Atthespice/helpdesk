// Placeholder — not implemented. Provisioned ahead of Phase 3 (Email Ingestion Channel) so
// the decision is captured in code, not just docs. See tech-stack.md's "Email connector:
// Gmail API" decision for the reasoning (chosen over Microsoft Graph / generic IMAP).
//
// When this gets built out, it needs:
//   - A Google Cloud project + OAuth 2.0 client (or a service account with domain-wide
//     delegation, if the support inbox is Google Workspace).
//   - Scopes: `gmail.readonly` (ingest) + `gmail.send` (agent-approved replies).
//   - Inbound delivery: either Gmail push notifications via a Pub/Sub topic/subscription
//     (needs a publicly reachable webhook endpoint — a tunnel like ngrok for local dev), or
//     polling `users.messages.list` on an interval as a simpler fallback.
//   - Thread matching: Gmail's `threadId` (preferred) or the standard `Message-ID`/
//     `In-Reply-To`/`References` headers, to append replies to an existing ticket instead of
//     creating a duplicate.
//   - Credentials stored the same way as other secrets in this project — see server/.env
//     (GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN, once implemented).

export function listenForInboundEmail(): never {
  throw new Error('Gmail ingestion not yet implemented — see Phase 3 in implementation-plan.md')
}

export function sendEmailReply(): never {
  throw new Error('Gmail send not yet implemented — see Phase 3 in implementation-plan.md')
}
