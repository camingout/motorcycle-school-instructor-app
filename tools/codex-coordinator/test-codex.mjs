
import { Codex } from "@openai/codex-sdk";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, writeFile, mkdir } from "node:fs/promises";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "../..");

const taskPath = path.join(currentDir, "tasks", "next-task.md");
const reportsDir = path.join(currentDir, "reports");

async function main() {
  await mkdir(reportsDir, { recursive: true });

  const task = (await readFile(taskPath, "utf8")).trim();

  if (!task) {
    throw new Error("Файл tasks/next-task.md порожній.");
  }

  console.log("MotoInstructor Codex Coordinator");
  console.log("Repository:", repoRoot);
  console.log("Task:", taskPath);
  console.log("Starting Codex in READ-ONLY mode...\n");

  const codex = new Codex();

  const thread = codex.startThread({
    workingDirectory: repoRoot,
    sandboxMode: "read-only",
    approvalPolicy: "never",
    networkAccessEnabled: false,
    webSearchMode: "disabled",
    threadSource: "motoinstructor-coordinator"
  });

  const result = await thread.run(`
Ти працюєш над проєктом MotoInstructor.

ВАЖЛИВІ ОБМЕЖЕННЯ:
- Тільки читання репозиторію.
- Не змінюй жодних файлів.
- Не запускай команди, які змінюють стан Git.
- Не виконуй commit, push або deploy.
- Не запускай інші Codex-процеси.

ЗАВДАННЯ КОРИСТУВАЧА:

${task}

Поверни структурований звіт українською мовою.
`);

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const reportPath = path.join(
    reportsDir,
    `report-${timestamp}.md`
  );

  const report = `# Звіт Codex

- Дата: ${new Date().toLocaleString("uk-UA")}
- Репозиторій: ${repoRoot}
- Git-гілка: local/interactive-development
- Режим: READ-ONLY
- Thread ID: ${thread.id ?? "невідомий"}

---

## Завдання

${task}

---

## Результат

${result.finalResponse}

`;

  await writeFile(reportPath, report, {
    encoding: "utf8",
    flag: "wx"
  });

  console.log("\n========== CODEX REPORT ==========\n");
  console.log(result.finalResponse);
  console.log("\n========== END REPORT ==========\n");

  console.log("Thread ID:", thread.id);
  console.log("Report saved:", reportPath);
}

main().catch((error) => {
  console.error("\nCodex coordinator failed:");
  console.error(error);
  process.exitCode = 1;
});
