import {readFile} from 'node:fs/promises';
import {Tokenizer} from '@huggingface/tokenizers';
import {InferenceSession,Tensor} from 'onnxruntime-node';
import {modelFiles,defaultDir} from './files.mjs';

const json=async path=>JSON.parse(await readFile(path,'utf8'));
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);

export async function makeRecognizer(dir=defaultDir){
  const paths=await modelFiles(dir);
  const tokenizer=new Tokenizer(await json(paths['tokenizer.json']),await json(paths['tokenizer_config.json']));
  const model=await InferenceSession.create(paths['model_quint8_avx2.onnx'],{
    executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1
  });
  async function encode(strings){
    const rows=strings.map(s=>tokenizer.encode(s.trim().toLowerCase()).ids.slice(0,128));
    const width=Math.max(...rows.map(r=>r.length));
    function tensor(fn){
      const data=new BigInt64Array(rows.length*width);
      rows.forEach((row,i)=>{
        for(let j=0;j<width;j++)data[i*width+j]=BigInt(fn(row,j));
      });
      return new Tensor('int64',data,[rows.length,width]);
    }
    const {last_hidden_state:out}=await model.run({
      input_ids:tensor((r,j)=>r[j]??1),attention_mask:tensor((r,j)=>j<r.length?1:0),token_type_ids:tensor(()=>0)
    });
    const size=out.dims[2];
    return rows.map((row,i)=>{
      // Only real token positions contribute to the mean. Normalization cancels the divisor.
      const vector=new Float32Array(size);
      for(let j=0;j<row.length;j++){
        const offset=(i*width+j)*size;
        for(let k=0;k<size;k++)vector[k]+=out.data[offset+k];
      }
      const norm=Math.sqrt(dot(vector,vector))||1;
      return vector.map(v=>v/norm);
    });
  }
  const texts=await json(new URL('../intent-examples.json',import.meta.url));
  const samples=Object.entries(texts).flatMap(([topic,strings])=>strings.map(text=>({topic,text})));
  for(let i=0;i<samples.length;i+=8){
    const batch=samples.slice(i,i+8);
    const vectors=await encode(batch.map(s=>s.text));
    batch.forEach((s,j)=>{s.vector=vectors[j];});
  }
  return async function classify(text){
    const [query]=await encode([text]);
    const scores=new Map();
    for(const s of samples){
      if(!scores.has(s.topic))scores.set(s.topic,[]);
      scores.get(s.topic).push(dot(query,s.vector));
    }
    const ranked=Array.from(scores,([topic,values])=>{
      const [a,b,c]=values.sort((x,y)=>y-x);
      return {topic,score:.6*a+.25*b+.15*c};
    }).sort((a,b)=>b.score-a.score);
    const [best,second]=ranked;
    if(best.topic==='unknown'||best.score<.46)return {intent:'unknown'};
    if(best.score>=.64 && best.score-second.score>=.09)return {intent:best.topic};
    const options=ranked.slice(0,2).filter(x=>x.topic!=='unknown' && x.score>=best.score-.10);
    return {intent:'unknown',suggest:options.map(x=>x.topic)};
  };
}
