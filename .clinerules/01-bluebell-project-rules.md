# Bluebell Bakehouse — Shared Project Rules (Cline)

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

## Next.js Version Alignment

Before modifying any Next.js code:
- Resolve the installed Next.js documentation directory from the relevant source file's location (in a monorepo, locate the correct Next.js package rather than assuming it exists at the repository root).
- Read the relevant guide under `node_modules/next/dist/docs/`.
- Follow the installed version's APIs, conventions and deprecation notices.
- Do not rely solely on training-data knowledge of Next.js.
- Do not remove or rewrite Next.js-generated instructions in AGENTS.md.

The installed Next.js version is declared in the project dependencies (`next` in `package.json` / `node_modules/next/package.json`); consult `node_modules/next/dist/docs/` for the version-specific guidance that applies to this project.