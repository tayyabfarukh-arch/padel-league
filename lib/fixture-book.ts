import { Workbook } from "exceljs";
import type { Worksheet } from "exceljs";
import type { Context, Fixture, Input } from "./fixture-plan";

const fields=["Tournament","Round","Court","Team 1","Team 2"];
const maxRows=1000;
function sheet(book:Workbook,title:string,headers:string[],widths:number[]){
  const page=book.addWorksheet(title,{views:[{state:"frozen",ySplit:1}],properties:{defaultRowHeight:22}});
  page.columns=headers.map((header,i)=>({header,width:widths[i]}));
  const head=page.getRow(1);
  head.height=30;
  head.eachCell(cell=>{
    cell.font={name:"Calibri",bold:true,color:{argb:"FFD3FF41"},size:12};
    cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF111A21"}};
    cell.alignment={vertical:"middle",indent:1};
  });
  return page;
}
function paint(ws:Worksheet,row:number,n:number,locked=false){
  for(let i=1;i<=n;i++){
    const cell=ws.getCell(row,i);
    cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:locked?"FFE7EAED":row%2?"FFF0F7F8":"FFFFFFFF"}};
    cell.font={name:"Calibri",size:11,color:{argb:locked?"FF455464":"FF104C86"}};
    cell.alignment={vertical:"middle",indent:1};
  }
}
export async function makeBook(c:Context,fixtures:Fixture[]){
  const book=new Workbook();
  book.creator="Padel Night";
  const width=Math.max(30,...c.teams.map(t=>t.name.length+5));
  const ws=sheet(book,"Schedule",fields,[Math.max(40,c.name.length+6),12,12,width,width]);
  const roster=sheet(book,"Teams",["Team name","Group","Player 1","Player 2"],[width,14,36,36]);
  const guide=sheet(book,"Guide",["Padel Night","Schedule import"],[22,100]);
  const names=new Map(c.teams.map(t=>[t.id,t.name]));
  c.teams.slice().sort((a,b)=>a.group.localeCompare(b.group)||a.name.localeCompare(b.name)).forEach((t,i)=>{
    roster.addRow([t.name,c.format==="regular"?t.group:"—",...t.names]);paint(roster,i+2,4);
  });
  roster.autoFilter="A1:D"+(c.teams.length+1);
  book.definedNames.add("Teams!$A$2:$A$"+(c.teams.length+1),"TeamList");
  const guideRows=[
    ["Tournament",c.name],["Format",c.format==="regular"?"Group fixtures only. Teams must be in the same group.":"Team Americano"],
    ["1   Enter matches","One row per match. Use both team dropdowns. Copy the tournament name into any extra rows."],
    ["2   Set slots","Rounds 1–"+c.rounds+" and courts 1–"+c.courts+". A court or player can only appear once per round."],
    ["3   Review","Grey rows have results. Do not change them. Removing a row never deletes a saved match."],
    ["4   Import","Save as .xlsx, upload under Schedule, check the preview and apply the changes."],
    ["Pairings","Existing pairs keep their sides. Changing a team adds a new pairing and keeps the old one."],
    ["Event reference",c.id]
  ];
  guideRows.forEach((r,i)=>{guide.addRow(r);paint(guide,i+2,2);guide.getRow(i+2).height=34;guide.getCell(i+2,2).alignment={wrapText:true,vertical:"middle",indent:1}});
  if(fixtures.length>maxRows)throw Error("This schedule exceeds 1,000 matches.");
  const count=Math.min(maxRows,Math.max(fixtures.length+20,60));
  for(let i=0;i<count;i++){
    const f=fixtures[i],r=i+2;
    ws.addRow([c.name,f?.round??null,f?.court??null,f?names.get(f.a):null,f?names.get(f.b):null]);
    paint(ws,r,5,!!f?.locked);
  }
  for(let r=2;r<=maxRows+1;r++){
    for(const col of [4,5])ws.getCell(r,col).dataValidation={type:"list",allowBlank:true,formulae:["TeamList"],showErrorMessage:true,error:"Select a team from the Teams sheet."};
    for(const col of [2,3])ws.getCell(r,col).dataValidation={type:"whole",operator:"between",allowBlank:true,formulae:[1,col===2?c.rounds:c.courts],showErrorMessage:true,error:"Choose a valid round or court."};
  }
  ws.autoFilter="A1:E"+(count+1);
  return book.xlsx.writeBuffer();
}

function inspectFile(bytes:ArrayBuffer){
  const view=new DataView(bytes);
  if(bytes.byteLength>2*1024*1024)throw Error("Choose a workbook smaller than 2 MB.");
  const fail=()=>{throw Error("Use a plain .xlsx workbook downloaded from this page.")};
  let end=bytes.byteLength-22;
  while(end>=0&&view.getUint32(end,true)!==0x06054b50)end--;
  if(end<0)fail();
  const total=view.getUint16(end+10,true);
  let offset=view.getUint32(end+16,true),expanded=0;
  if(!total||total>150)fail();
  for(let n=0;n<total;n++){
    if(offset+46>end||view.getUint32(offset,true)!==0x02014b50)fail();
    expanded+=view.getUint32(offset+24,true);
    if(expanded>12*1024*1024)fail();
    offset+=46+view.getUint16(offset+28,true)+view.getUint16(offset+30,true)+view.getUint16(offset+32,true);
  }
}
export async function readBook(bytes:ArrayBuffer,c:Context):Promise<Input[]>{
  inspectFile(bytes);
  const book=new Workbook();
  await book.xlsx.load(bytes);
  const ws=book.getWorksheet("Schedule");
  if(!ws||fields.some((name,i)=>ws.getCell(1,i+1).value!==name))throw Error("Keep the original Schedule tab and all five headings.");
  if(book.getWorksheet("Guide")?.getCell("B9").value!==c.id)throw Error("Download a template for the selected tournament. Keep the Guide sheet unchanged.");
  if(ws.rowCount>maxRows+1)throw Error("Limit the schedule to 1,000 matches.");
  const rows:Input[]=[];
  ws.eachRow((row,line)=>{
    if(line===1)return;
    const values=fields.map((_,i)=>{
      const v=row.getCell(i+1).value;
      if(v==null)return "";
      if(typeof v!=="string"&&typeof v!=="number")throw Error("Row "+line+" · Use plain names and numbers, without formulas or links.");
      return String(v).trim();
    });
    row.eachCell((cell,col)=>{if(col>5&&cell.value!=null)throw Error("Row "+line+" · Keep only the five schedule columns.")});
    if(values.slice(1).some(Boolean))rows.push({line,values});
  });
  return rows;
}
