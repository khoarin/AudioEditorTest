/**
 * Project file save/load (SPEC §8). The project JSON holds references +
 * parameters only — never copied audio. Decoded buffers live in the
 * sourceStore; on load, any source whose buffer is absent is flagged for
 * relink (scenario J4) rather than failing silently.
 */
import { type Project, PROJECT_VERSION } from '@lib/types';
import { useEditor } from './store';
import { sourceStore } from '@engine/source-store';

export function serializeProject(project: Project): string {
  return JSON.stringify(project, null, 2);
}

export function saveProjectToFile(): void {
  const project = useEditor.getState().project;
  const blob = new Blob([serializeProject(project)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'project.waproj.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface LoadResult {
  project: Project;
  missingSources: string[];
}

export function parseProject(json: string): LoadResult {
  const data = JSON.parse(json) as Project;
  if (typeof data.version !== 'number') throw new Error('Not a valid project file.');
  if (data.version > PROJECT_VERSION) {
    throw new Error(`Project version ${data.version} is newer than supported (${PROJECT_VERSION}).`);
  }
  const missingSources = data.sources.filter((s) => !sourceStore.has(s.id)).map((s) => s.name);
  return { project: data, missingSources };
}
