const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync('app.js','utf8');
const create = source.slice(source.indexOf('function createPlan('),source.indexOf('function draw('));
const output = {};
for (const [name,plan] of Object.entries(JSON.parse(fs.readFileSync('validation016/fixtures/reference.json')))) {
  const fields = {analysis:name,animals:plan.ids.length,trials:plan.trials};
  const children = plan.phases.map(pair=>({querySelectorAll:()=>pair.map(value=>({value}))}));
  const editedIds = new Map(plan.ids.entries());
  const context = {editedIds,state:{rows:[]},page:0,t:key=>key,post:(route,data)=>data.rows,
    $:key=>key==='stages'?{children}:{value:fields[key]}};
  const run = ()=>vm.runInNewContext(create+'\ncreatePlan({preventDefault(){}})',context);
  output[name]={rows:run(),duplicate:'accepted'};
  editedIds.set(1,editedIds.get(0));
  try {run()} catch(error) {output[name].duplicate=error.message}
}
fs.writeFileSync('validation016/raw/plans.json',JSON.stringify(output));
