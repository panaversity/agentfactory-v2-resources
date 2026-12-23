# The AI Agent Factory, Second Edition: Resources

The files you need for the hands-on parts of *The AI Agent Factory*, Second Edition. There is one folder for each lab in `labs/`, and `practice/` holds the folders for the book's short practice exercises. Every name, number and company in them is invented.

## Get a lab

Click the lab's link in the book. Your browser downloads a zip file. Unzip it and open its `README.md` first.

You can also download a lab here:

| Chapter | Lab | Download |
| --- | --- | --- |
| Claude and ChatGPT 2.0, Build Something: short practice tasks | The practice files | [brightline-practice-build-something.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-practice-build-something.zip) |
| Claude and ChatGPT 2.0, ChatGPT: the prompting test | The jobs, prompts, answers and scoring keys | [prompting-guide-test.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/prompting-guide-test.zip) |
| 1. From Chatbots to AI Workers | A real job, checked | [brightline-lab-ch01.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch01.zip) |
| 2. What Is an AI Worker? | The first Role Contract | [brightline-lab-ch02.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch02.zip) |
| 3. The 10-80-10 Operating Rhythm | The same one line | [brightline-lab-ch03.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch03.zip) |
| 4. The Architecture in One Picture | Where each part lives | [brightline-lab-ch04.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch04.zip) |
| 5. The Four-Part Brief | The payment-run brief | [brightline-lab-ch05.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch05.zip) |
| 6. The Review Contract | The checks come first | [brightline-lab-ch06.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch06.zip) |
| 7. The Authority Envelope | May, then can | [brightline-lab-ch07.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch07.zip) |
| 8. Context, Memory, Knowledge and State | Where each answer comes from | [brightline-lab-ch08.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch08.zip) |
| 9. Work That Runs Without You | When nobody is watching | [brightline-lab-ch09.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch09.zip) |
| 10. Governance and Responsible Use | Yes, on these terms | [brightline-lab-ch10.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch10.zip) |
| 11. When the Worker Goes Wrong | Where each failure lives | [brightline-lab-ch11.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch11.zip) |
| 12. Agentic Coding: Claude Code, Codex and OpenCode | The first repository, on three agents | [brightline-lab-ch12.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch12.zip) |
| 12. Agentic Coding: short practice exercises | The practice folder | [brightline-practice-ch12.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-practice-ch12.zip) |
| 13. Programming Fundamentals in the AI Era: TypeScript and Python | The due-date calculator in two languages | [brightline-lab-ch13.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch13.zip) |
| 14. Structuring Programs in the AI Era: Objects, Data and Async | Models and an async client in two languages | [brightline-lab-ch14.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch14.zip) |
| 15. Trusting Code in the AI Era: Tests, Types, Pull Requests and Code Review | A reviewed pull request | [brightline-lab-ch15.zip](https://github.com/panaversity/agentfactory-v2-resources/releases/latest/download/brightline-lab-ch15.zip) |

A lab's `answer-key/` folder holds its answers, and its `LAB.md` tells you when to open it. A lab whose learners upload files to an AI keeps its answer keys out of its zip: its `LAB.md` links one key per task from the latest release instead.

## How this repository works

Each folder in `labs/` is one lab. When a lab changes on `main`, a GitHub Action zips every lab folder and publishes the zips as a new release. Chapter 1's zip leaves out `answer-key/`, and holds its `inputs/` folder only as `inputs.zip`: the one file its learners give the AI. Code that makes a lab's files lives in `tools/`, outside every zip.

Chapter 1's first version, `labs/brightline-lab/`, stays until the book's Chapter 1 page links `brightline-lab-ch01.zip`. Then it is deleted, and its zip leaves the release. The book links to the latest release, so a link always downloads the newest copy.

Each folder in `practice/` holds the files for the short practice exercises of one book page, or of one section. It is not a lab: it has no answer keys, and it is zipped whole in the same release. One folder is different: `prompting-guide-test/` is the evidence behind a test the book reports, so it includes its scoring keys. A practice folder may also list files in `single-files.txt`. The release then publishes each listed file on its own, under its own name, so a book page can give a reader one file with one click.

To add a lab, add its folder under `labs/`, add a row to the table above, and push to `main`.

## License

Apache-2.0. See [LICENSE](LICENSE).
