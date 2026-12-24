import { expect, it } from 'vitest';
import { projectFileName, serializeProject } from '../../src/persistence/projectJson';
import { FIRST_PRESETS } from '../../src/presets/first';

/** `examples/` holds the first presets as saved files. Update them with `npm test -- -u`. */
it.each(FIRST_PRESETS)('examples/ matches preset $name', async ({ project }) => {
  await expect(serializeProject(project)).toMatchFileSnapshot(`../../examples/${projectFileName(project)}`);
});
