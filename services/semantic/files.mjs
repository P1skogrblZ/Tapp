import {createHash} from 'node:crypto';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';

const repo='https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/resolve/e8f8c211226b894fcb81acc59f3b34ba3efd5f42/';
const files={
  'tokenizer.json':'2c3387be76557bd40970cec13153b3bbf80407865484b209e655e5e4729076b8',
  'tokenizer_config.json':'5036ea374ffedd706e3bef33e2e0d6953cb868ef8a490e76e32ba0faa37a6b9b',
  'model_quint8_avx2.onnx':'98a01d88b7de996cdea58c32ca71208c09968d143798814b2ea09d3439dc334f'
};
export const defaultDir=join(homedir(),'.cache','tapp','multilingual-minilm-v1');
export async function modelFiles(dir,download=false){
  const paths={};
  if(download)await mkdir(dir,{recursive:true});
  for(const [name,sha] of Object.entries(files)){
    const path=join(dir,name);
    let bytes,create=false;
    try{bytes=await readFile(path);}
    catch(e){
      if(!download || e.code!=='ENOENT')throw e;
      const response=await fetch(repo+(name.endsWith('.onnx')?'onnx/':'')+name,{signal:AbortSignal.timeout(240000)});
      if(!response.ok)throw Error('Download failed: '+name+' '+response.status);
      bytes=Buffer.from(await response.arrayBuffer());
      create=true;
    }
    if(createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('Unexpected contents: '+name);
    if(create)await writeFile(path,bytes,{flag:'wx'});
    paths[name]=path;
  }
  return paths;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=process.env.TAPP_MODEL_DIR||defaultDir;
  await modelFiles(dir,true);
  console.log('MiniLM ready in',dir);
}
