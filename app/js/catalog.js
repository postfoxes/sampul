// The app's title sources, connected to the stored collection.
import { createSources, SOURCE_NAME } from './sources.js';
import { getTitle } from './entries.js';

export const sources = createSources({ getStored: getTitle });
export { SOURCE_NAME };
