import { copyFile, mkdir, readFile } from 'node:fs/promises';

const local = path => new URL(path, import.meta.url);
const expected = JSON.parse(await readFile(local('./package.json'), 'utf8')).dependencies.vue;
const installed = await readFile(local('./node_modules/vue/package.json'), 'utf8').catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});

if (installed === null || JSON.parse(installed).version !== expected) {
  console.error(`建置需要本機 Vue ${expected} 套件。請從已核准的離線套件來源備妥後重試。`);
  process.exitCode = 1;
} else {
  await mkdir(local('./dist/'), { recursive: true });
  for (const file of ['index.html', 'styles.css', 'app.mjs', 'flow.mjs', 'view.mjs', 'camera.mjs']) {
    await copyFile(local('./src/' + file), local('./dist/' + file));
  }
  await copyFile(local('./node_modules/vue/dist/vue.runtime.esm-browser.prod.js'), local('./dist/vue.mjs'));
  await copyFile(local('./node_modules/vue/LICENSE'), local('./dist/vue.LICENSE'));
}
