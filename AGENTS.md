<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Bluebell Bakehouse — Shared Project Rules (OpenCode)

These rules apply to all agent work in this repository. Follow them before making changes.

## Project Architecture
- Frontend: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4.
- Backend: Express 5 + TypeScript (`backend/`).
- Database: MongoDB.
- Payments: Razorpay.
- Authentication: JWT in secure httpOnly cookies.
- Preserve the existing architecture and coding conventions. Do not introduce parallel frameworks/patterns without explicit approval.

## Engineering Requirements
- Inspect existing code before changing it. Reuse existing components, utilities, services, routes, and models.
- Avoid duplicate implementations.
- Validate all inputs on the backend.
- Never expose secrets or sensitive customer information.
- Apply authentication and authorization checks to protected operations.
- Never expose internal stock, cost, or supplier fields through public APIs.
- Preserve guest checkout functionality.
- Do not weaken existing security controls to make tests pass.

## Testing Requirements
- Identify the correct existing test commands before executing them.
- Run targeted tests for modified functionality.
- Run backend and frontend typechecks where relevant (`npx tsc --noEmit`, backend typecheck as configured).
- Run broader tests when practical.
- Report actual test counts and failures with evidence (command/exit code/output summary).
- Never claim a test passed without execution evidence.
- Do not change test expectations merely to hide a real defect.

## Git and Worktree Safety
- Never switch branches automatically.
- Never reset, clean, rebase, cherry-pick, or delete branches.
- Never discard user modifications or untracked files.
- Never modify another worktree.
- Never commit, push, merge, or deploy without explicit approval.
- Before implementation, report branch, HEAD, and working-tree status.
- Never assume an omitted worktree has been deleted.

## Environment and Deployment Safety
- Never print, copy, or expose environment variable values, tokens, credentials, or encrypted secrets.
- Inspect variable names and presence only when authorized.
- Never change production or staging settings without approval.
- Never trigger deployments or workflows without approval.
- Never use production customer data for testing.
- Staging must have verified database isolation and external side-effect protections before UAT.

## Agent Collaboration
- Only one agent may edit a given worktree at a time.
- Before editing, identify the assigned worktree and branch.
- Do not silently overwrite changes made by another agent.
- Review Git diffs before declaring implementation complete.
- Clearly separate VERIFIED, PARTIALLY VERIFIED, and UNKNOWN.