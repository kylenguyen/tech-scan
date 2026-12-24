const U = "http://127.0.0.1:8765";
export default async (b) => {
  await b.size(1440, 900);
  await b.go(U + "/login");
  await b.shot("01-login");
  b.log(await b.eval(`(async()=>{const r=await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'kyle',password:'reviewpass1'})});return r.status})()`));
  await b.go(U + "/"); await b.sleep(1000);
  await b.shot("02-overview"); await b.shot("02-overview-full", true);
  await b.go(U + "/review"); await b.sleep(1500);
  await b.shot("03-review"); await b.shot("03-review-full", true);
  await b.go(U + "/library"); await b.sleep(1000);
  await b.shot("04-library"); await b.shot("04-library-full", true);
  await b.go(U + "/initiatives/1"); await b.sleep(1000);
  await b.shot("05-initiative"); await b.shot("05-initiative-full", true);
};
