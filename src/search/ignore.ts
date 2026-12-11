import ignore from 'ignore';

/**
 * Compiles the contents of ignore files, which have the syntax of `.gitignore`, into a test for
 * paths relative to the folder of those files. The rules of a later file win over an earlier one.
 */
export const compileIgnoreFiles = (contents: string[]) => {
  const rules = ignore();
  for (const content of contents) {
    rules.add(content);
  }
  return (path: string) => rules.ignores(path);
};
