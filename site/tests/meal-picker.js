// Exercise the same keyboard and numeric entry paths as the calendar UI.
module.exports=async function chooseMeal(p,target){
  const [day,clock]=target.split("T");
  const [year,month]=day.split("-").map(Number);
  const [hour,minute]=clock.split(":").map(Number);
  await p.click(".meal-trigger");
  const grid=p.locator(".meal-days");
  const start=(await grid.locator("button").first().getAttribute("data-date")).split("-").map(Number);
  let distance=(year-start[0])*12+month-start[1];
  while(distance){
    const step=Math.abs(distance)>=12?12:1;
    await grid.locator('[tabindex="0"]').press((step===12?"Shift+":"")+(distance>0?"PageDown":"PageUp"));
    distance-=Math.sign(distance)*step;
  }
  await grid.locator('[data-date="'+day+'"]').click();
  const inputs=p.locator(".meal-clock input"),period=p.locator(".meal-clock>button");
  const twelve=await period.count();
  await inputs.first().fill(String(twelve?hour%12||12:hour));
  await inputs.last().fill(String(minute));
  if(twelve && await period.innerText()!==(hour<12?"AM":"PM"))await period.click();
  await p.click(".meal-apply");
};
