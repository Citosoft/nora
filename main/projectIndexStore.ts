import type { ProjectSummary } from "@shared/appTypes";
import fs from "node:fs/promises";
import path from "node:path";
import { writeJsonFile } from "./helpers/writeJsonFile";
import { parseStoredProjectSummaries } from "./helpers/storedProjectSummary";

export class ProjectIndexStore {
  constructor(
    private readonly indexPath: string,
    private readonly getProjectFilePath: (projectId: string) => string
  ) {}

  async load(): Promise<ProjectSummary[]> {
    try {
      const raw = await fs.readFile(this.indexPath, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      return parseStoredProjectSummaries(parsed);
    } catch {
      return [];
    }
  }

  async saveAll(items: ProjectSummary[]): Promise<void> {
    await writeJsonFile(this.indexPath, items);
  }

  async save(project: ProjectSummary): Promise<ProjectSummary[]> {
    const existing = await this.load();
    const existingIndex = existing.findIndex((item) => item.id === project.id);
    const next =
      existingIndex === -1
        ? [...existing, project]
        : existing.map((item, index) => (index === existingIndex ? project : item));
    await this.saveAll(next);
    const projectFile = this.getProjectFilePath(project.id);
    await writeJsonFile(projectFile, project);
    return next;
  }

  async remove(projectId: string): Promise<ProjectSummary[]> {
    const existing = await this.load();
    const next = existing.filter((item) => item.id !== projectId);
    await this.saveAll(next);
    const projectFile = this.getProjectFilePath(projectId);
    await fs.rm(path.dirname(projectFile), {
      recursive: true,
      force: true
    }).catch(() => {});
    return next;
  }
}
