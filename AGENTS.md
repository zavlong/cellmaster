# Agent Instructions for Cellmaster

## Automatic Git Commits & Live Firebase Hosting Deploys
Upon completing every user request, refactor, or feature update in `c:\Users\zavie\Downloads\Cellmaster`:
1. Ensure the code compiles cleanly (`npm.cmd run build`).
2. Stage all modifications in `c:\Users\zavie\Downloads\Cellmaster` (`git add .`) and create a semantic commit (`git commit -m "..."`).
3. Deploy live to Firebase Hosting (`npx.cmd firebase-tools deploy --only hosting` -> `https://zellmaker.web.app`).
4. Summarize the commit hash and live URL in the user-facing response.
