const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const ts = require("typescript");
const {Workbook}=require("exceljs");
function source(name){
 const code=ts.transpileModule(readFileSync("lib/"+name+".ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const obj={};new Function("exports","require",code)(obj,require);return obj;
}
const {plan,payload,fingerprint}=source("fixture-plan");
const {makeBook,readBook}=source("fixture-book");
const event={id:"example",name:"Friendly Cup",format:"regular",status:"upcoming",courts:2,rounds:200,teams:["A","B","C","D","E"].map((name,i)=>({id:name,name,names:[name+"1",name+"2"],players:[name+"1",name+"2"],group:i===4?"B":"A"})),games:[]};
const row=(a,b,r=1,c=1,line=2)=>({line,values:[event.name,String(r),String(c),a,b]});
const ab=row("A","B"),cd=row("C","D",1,2,3);
const old={id:"old",a:"A",b:"B",round:1,court:1,group:"A",locked:false};
const saved={...event,games:[old]};
async function main(){
 assert.equal(plan(event,[ab,cd]).writes.length,2);
 for(const bad of [row("B","A",2),row("A","A"),row("A","C",1,2),row("C","D"),row("A","E",3),row("C","D",2,3),row("X","C",3),row("C","D",0),row("C","D",1.5)])assert.ok(plan(event,[ab,bad]).errors.length);
 assert.ok(plan(saved,[row("C","D")]).errors.length);
 assert.ok(plan({...saved,games:[{...old,locked:true}]},[row("A","B",3)]).errors.length);
 assert.ok(plan({...saved,status:"completed"},[cd]).errors.length);
 assert.equal(plan(saved,[row("B","A")]).writes.length,0);
 const moved=await payload(saved,[row("B","A",2)]);
 assert.equal(moved[0].id,"old");assert.equal(moved[0].team_1_id,"A");
 assert.equal("team_1_games" in moved[0],false);
 assert.equal((await payload(event,[ab]))[0].id,(await payload(event,[row("B","A")]))[0].id);
 assert.equal((await payload({...event,format:"team_americano"},[ab]))[0].side_1_team_id,"A");
 assert.notEqual(fingerprint(saved),fingerprint(event));
 const buffer=Uint8Array.from(await makeBook(saved,[old])).buffer;
 assert.deepEqual(await readBook(buffer,saved),[ab]);
 await assert.rejects(readBook(buffer,{...saved,id:"other"}));
 const book=new Workbook();await book.xlsx.load(buffer);
 const page=book.getWorksheet("Schedule");
 assert.equal(page.getCell("E2").dataValidation.type,"list");
 page.getCell("B2").value=2;
 const edited=await readBook(Uint8Array.from(await book.xlsx.writeBuffer()).buffer,saved);
 assert.equal(plan(saved,edited).changes[0].action,"Move");
 page.getCell("B2").value={formula:"2+2",result:4};
 await assert.rejects(readBook(Uint8Array.from(await book.xlsx.writeBuffer()).buffer,saved));
 console.log("Fixture checks and Excel round trip passed");
}
main().catch(e=>{console.error(e);process.exitCode=1});
