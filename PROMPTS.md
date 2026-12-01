# User Prompts (Verbatim)

This file contains all user prompts from the session, preserved verbatim.

## Prompt 1

````text
We have to design the backend of a resume-job match checker in which we would be provided a resume, we have to parse it, and compare it with the job description given as text, calculate how well they match, list the missing skills and suggest which ones to add first

You have to write the backend in Node.js and make it reasonably complex, not extremely complex but not too simple as well, first design a system around it, discuss everything with me and then only proceed for development
````

## Prompt 2

````text
1. JavaScript
2. Hybrid but make sure the fallback is good enough
3. Stateless / in memory for the first thing, then MongoDB
4. Yes
5. Add user authentication using JWTs

Also, argue against this design and make sure your decisions are good enough before proceeding, also start coding now
````

## Prompt 3

````text
Ok, now that you have confirmed it works, access the saved projects on Stitch and thereby implement that frontend with project ID 11918323287054725127 on Stitch and complete my backend, frontend and DB configuration accordingly, try to keep it quick since we are short on time
````

## Prompt 4

````text
Create a .gitignore and do the required plumbing quickly
````

## Prompt 5

````text
This is a Node.js (ESM) Express app. Make ONLY the small edits below. Do not
restructure, rename, or reformat anything else, and don't add new dependencies.
After the edits, run `npm test` and confirm all tests still pass.

1. src/config/env.js: change JWT_SECRET to `.min(32)`. In loadConfig, if
   NODE_ENV is 'production' and JWT_SECRET starts with 'replace-with', throw an
   error saying a real secret must be set.

2. docker-compose.yml: change the Mongo port mapping from "27017:27017" to
   "127.0.0.1:27017:27017".

3. src/app.js: add a second express-rate-limit limiter on
   '/api/v1/auth/login' and '/api/v1/auth/register' (windowMs 15 min,
   limit 10, same options as the existing limiter). Skip it when
   config.nodeEnv === 'test', like the existing one. Also add
   `app.set('trust proxy', Number(process.env.TRUST_PROXY) || 0)` near the top.

4. src/services/matchService.js: the report cache ignores jobTitle. Include
   jobTitle in the jdHash input, e.g.
   sha256Normalized(`${jobTitle || ''}\n${jobDescription}`).

5. src/services/matchService.js and resumeService.js: reject jobDescription or
   resumeText longer than 20000 characters with a ValidationError
   ("... must be 20,000 characters or fewer.").

6. src/domain/llmAdapter.js: add `.max(20)` to both the semanticBridges and
   tailoredAdvice arrays in llmResponseSchema.

7. src/server.js: inside shutdown(), add
   `setTimeout(() => process.exit(1), 10000).unref();` before server.close().

Then list the files you changed and show the final `npm test` output.
````

## Prompt 6

````text
Now, update the README according to the prompts I gave you, also update the README to include the class diagrams and all, do it quick since we are short on time
````

## Prompt 7

````text
You also have to include the prompts that I gave you consolidated in the README
````

## Prompt 8

````text
Add another markdown file to include all the prompts I gave you, as it is
````
