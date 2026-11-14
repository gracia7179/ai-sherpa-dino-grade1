const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const name='modular-phase6-test.cjs',file=path.join(__dirname,name);
process.env.MODULAR_CAPTURE_DIR=path.resolve(__dirname,'../.tmp/search-repost/existing-integration');
let source=fs.readFileSync(file,'utf8').replace('chromium.launch({headless:true})',"chromium.launch({headless:true,channel:'chrome'})");
// Current lessons restore the visible page; the old test always clicked four times.
for(const page of ['page','second'])source=source.replaceAll(`for(let i=0;i<4;i++)await ${page}.locator('#next').click();`,`for(let i=0;i<4&&await ${page}.locator('.practice-sheet').isHidden();i++)await ${page}.locator('#next').click();`);
const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;mod._compile(source,file);
