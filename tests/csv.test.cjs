const test = require("node:test");
const assert = require("node:assert/strict");
const {parse, clean, serialize} = require("../dist/csv.js");

test("handles BOM, CRLF, CR, LF, quoted commas, escaped quotes and multiline fields", () => {
  const rows = parse('\uFEFFcode,note\r\n1,"one,two"\r2,"a""b"\n3,"x\r\ny"\r\n');
  assert.deepEqual(rows,[["code","note"],["1","one,two"],["2",'a"b'],["3","x\r\ny"]]);
  assert.deepEqual(parse(serialize(clean(rows,{}).result)),rows);
});

test("keeps a final empty one-column record through export and re-import", () => {
  const rows = parse('item\nvalue\n""');
  assert.equal(rows.length,3);
  assert.deepEqual(parse(serialize(clean(rows,{}).result)),rows);
});

test("blank lines can be removed or retained without hiding incomplete records", () => {
  const data = parse("item,quantity\n\nA,1\n ,  \n,\n");
  assert.deepEqual(data[1],["",""]);
  assert.equal(clean(data,{empty:true}).removed,3);
  assert.equal(clean(data,{}).result.length,5);
  assert.throws(()=>parse("a,b\nc"),/Record 2/);
  assert.throws(()=>parse('a,b\n""'),/Record 2/);
});

test("rejects empty, binary and malformed text", () => {
  for (const text of ["","\uFEFF","\n","\0","a\nb\"","a\n\"b","a\n\"b\"x","a\n1,2"]) {
    assert.throws(()=>parse(text));
  }
});

test("applies header cleanup and dedupe in order, keeping original values intact", () => {
  const data = parse("Item name,Qty\n A ,1\nA,1\nA,2\nItem_name,Qty");
  const {result,removed,changed} = clean(data,{headers:true,trim:true,dedupe:true});
  assert.equal(removed,1);
  assert.equal(changed,2);
  assert.deepEqual(result.map(r=>r.index),[0,1,3,4]);
  assert.equal(result[0].cells[0],"Item_name");
  assert.equal(data[1][0]," A ");
  assert.equal(clean(data,{dedupe:true}).removed,0);
});

test("guards formula-like headers and fields while preserving signed decimal numbers", () => {
  const rows = [["=heading"],[" =1+1"],["+text"],["-label"],["@tag"],["\tvalue"],["＝value"],["-12.5"],["+1e2"]];
  const {result,flagged} = clean(rows,{});
  assert.equal(flagged,7);
  assert.deepEqual(parse(serialize(result)),rows.map(([v],i)=>[i<7?"'"+v:v]));
  assert.deepEqual(parse(serialize(result,false)),rows);
});

test("bounds column, record and total cell counts", () => {
  assert.throws(()=>parse(",".repeat(1024)),/columns/);
  assert.throws(()=>parse("x\n".repeat(100002)),/100,000/);
  assert.throws(()=>parse(",,,,,\n".repeat(84000)),/500,000/);
});

test("large field and Unicode round trip", () => {
  const rows = [["a","b"],["🌙","x".repeat(1000000)]];
  assert.deepEqual(parse(serialize(clean(rows,{}).result)), rows);
});
