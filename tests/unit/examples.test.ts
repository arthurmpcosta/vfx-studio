import { expect, it } from 'vitest';
import { projectFileName, serializeProject } from '../../src/persistence/projectJson';
import { PRESETS } from '../../src/presets/presets';

/** `examples/` holds the presets as saved files. Update them with `npm test -- -u`. */
it.each(PRESETS)('examples/ matches preset $name', async ({ project }) => {
  await expect(serializeProject(project)).toMatchFileSnapshot(`../../examples/${projectFileName(project)}`);
});
