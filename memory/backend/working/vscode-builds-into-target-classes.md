---
name: vscode-builds-into-target-classes
description: VS Code's Java extension writes into the same target/classes the running app reloads from; a full IDE rebuild or a broken IDE class causes NoClassDefFoundError or "Unresolved compilation problems" that are not code bugs.
metadata:
  type: reference
---

# VS Code's Java extension builds into `target/classes`

The VS Code Java extension compiles into `backend/target/classes`, the same folder Spring DevTools
watches. Usually that is good: save a file and the app reloads.

## Two ways it goes wrong (neither is a bug in your code)

**1. `NoClassDefFoundError` on a class that clearly exists.** A full IDE rebuild or a clean deletes
every class file at once, and a request that runs at that moment fails. Do not debug the code. Run
`./mvnw -q -o compile -DskipTests` and let the app reload. Never run `mvn clean` while the server is up.

**2. `java.lang.Error: Unresolved compilation problems`.** Only the IDE writes this. Maven refuses to
write a class that does not compile. The IDE left a broken stub class behind.

- To find stubs, search the class files with Python, not `grep` (the `grep` here skips binary files):
  `b'Unresolved compilation' in open(path, 'rb').read()` over every `.class`.
- Fix with the server still running: delete just those `.class` files, run
  `./mvnw -q -o compile -DskipTests`, check again. The app reloads in seconds.

A deleted `.java` file leaves its `.class` behind. Remove it by hand, or the old endpoint still works.
