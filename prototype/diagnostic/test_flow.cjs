const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function run(version,profile,output){let callback;function el(){return {children:[],textContent:'',append(...x){this.children.push(...x)},replaceChildren(){this.children=[]}}}const result=el();const fields={version:{value:version},profile:{value:profile},output:{value:output},result,form:{addEventListener(_,cb){callback=cb}}};const document={getElementById:id=>fields[id],createElement:el,createTextNode:t=>({textContent:t})};vm.runInNewContext(script,{document});callback({preventDefault(){}});const text=n=>n.textContent+' '+(n.children||[]).map(text).join(' ');return text(result);}
let checks=[];function check(name,f){f();checks.push({name,status:'PASS'});}
check('unknown context asks output clarification',()=>assert(run('unknown','unknown','unknown').includes('需要补充一个关键信息')));
check('15.0 Intent path includes action/category/delivery',()=>assert(run('15','yes','intent').includes('action、category')));
check('other version retains applicability warning',()=>assert(run('other','yes','intent').includes('不能直接保证')));
check('keystroke does not prescribe Intent configuration',()=>assert(run('15','no','keystroke').includes('不要照搬 Intent')));
check('all 27 combinations preserve uncertainty and actual-test boundary',()=>{for(const v of ['unknown','15','other'])for(const p of ['unknown','no','yes'])for(const o of ['unknown','intent','keystroke']){let t=run(v,p,o);assert(t.includes('不是已确认诊断'));assert(t.includes('LLM 评估均未运行'));}});
check('no external scripts or network API calls',()=>{assert(!/<script[^>]+src=/.test(html));assert(!/fetch\(|XMLHttpRequest|localStorage/.test(script));});
const result={kind:'isolated_javascript_dom_stub_tests_not_browser_or_device_tests',checks};fs.writeFileSync(__dirname+'/flow_test_results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
