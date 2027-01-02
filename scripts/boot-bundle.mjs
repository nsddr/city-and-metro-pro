import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// 把入口 <template id="startup"> 中按顺序执行的普通脚本合并成一个启动包。
// 这样线上只需一次请求即可开始执行，不需要为 160 多个脚本逐个等待跨洋往返；
// 各城市地理文件仍通过 type="application/city-metro-geo" 保持按需加载。
export async function bootBundle(root, write = false) {
  const { gzipSync } = await import('node:zlib');
  const html = await readFile(path.join(root, 'index.html'), 'utf8');
  const template = html.match(/<template id="startup">([\s\S]*?)<\/template>/);
  if (!template) throw new Error('入口缺少启动脚本模板');
  const tags = [...template[1].matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)];
  const files = tags.filter(m => !/\btype=/.test(m[1] + m[3])).map(m => m[2].split('?')[0]);
  if (!files.length || files[files.length - 1] !== 'js/main.js') throw new Error('启动脚本列表异常：主循环必须最后执行');
  const parts = [];
  for (const file of files) {
    const source = await readFile(path.join(root, file), 'utf8');
    parts.push(source.replace(/\r\n/g, '\n'));
  }
  const output = "'use strict';\n// 由 scripts/boot-bundle.mjs 按 index.html 启动列表顺序合并生成，请勿手改。\n" + parts.join('\n;\n') + '\n';
  const size = String(Buffer.byteLength(output, 'utf8'));
  const links = [...template[1].matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map(m => m[1].split('?')[0]);
  if (!links.length) throw new Error('入口缺少启动样式表');
  const cssParts = [];
  for (const file of links) cssParts.push((await readFile(path.join(root, file), 'utf8')).replace(/\r\n/g, '\n'));
  const cssOutput = '/* 由 scripts/boot-bundle.mjs 按 index.html 样式列表顺序合并生成，请勿手改。 */\n' + cssParts.join('\n');
  if (write) {
    await writeFile(path.join(root, 'js/boot-bundle.js'), output);
    // 预压缩副本：线上首开只下载约五分之一体积，浏览器端用 DecompressionStream 解压（旧浏览器回退普通 js）。
    await writeFile(path.join(root, 'js/boot-bundle.js.gz'), gzipSync(Buffer.from(output, 'utf8'), { level: 9 }));
    await writeFile(path.join(root, 'js/boot-bundle.size'), size);
    await writeFile(path.join(root, 'css/boot-bundle.css'), cssOutput);
  } else {
    try {
      const existing = await readFile(path.join(root, 'js/boot-bundle.js'), 'utf8');
      const existingSize = await readFile(path.join(root, 'js/boot-bundle.size'), 'utf8');
      const existingCss = await readFile(path.join(root, 'css/boot-bundle.css'), 'utf8');
      if (existing !== output || existingSize !== size || existingCss !== cssOutput) throw new Error('启动包已过期，请重新构建');
    } catch (e) {
      if (e.message && e.message.includes('启动包已过期')) throw e;
      throw new Error('启动包缺失，请运行 node scripts/build.mjs');
    }
  }
  return { files: files.length, bytes: Number(size), cssFiles: links.length };
}
