/* Pure calculation functions. Currency is INR; internal precision is retained until display/export. */
export const DAY_MS = 86400000;
export const money = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const roundRupee = n => Math.round(n);
export const parseDate = s => { const [y,m,d] = String(s).split('-').map(Number); return new Date(Date.UTC(y,m-1,d)); };
export const dateISO = d => d.toISOString().slice(0,10);
export const addMonths = (date, months, preferredDay = date.getUTCDate()) => {
  const y = date.getUTCFullYear(), m = date.getUTCMonth() + months;
  const first = new Date(Date.UTC(y,m,1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(preferredDay,last)));
};
export const daysInYear = d => ((d.getUTCFullYear()%4===0 && d.getUTCFullYear()%100!==0) || d.getUTCFullYear()%400===0) ? 366 : 365;
export function emiFor(principal, annualRatePct, months) {
  if (!(principal >= 0) || !(months > 0) || !(annualRatePct >= 0)) throw new Error('Principal, rate and tenure must be non-negative; tenure must be positive.');
  if (principal === 0) return 0;
  const r = annualRatePct / 1200;
  return r === 0 ? principal / months : principal * r * Math.pow(1+r,months) / (Math.pow(1+r,months)-1);
}
function validateLoan(p) {
  if (!Number.isFinite(p.principal) || p.principal <= 0) throw new Error('Loan principal must be greater than zero.');
  if (!Number.isFinite(p.annualRatePct) || p.annualRatePct < 0 || p.annualRatePct > 50) throw new Error('Annual interest rate must be between 0% and 50%.');
  if (!Number.isInteger(p.tenureMonths) || p.tenureMonths < 1 || p.tenureMonths > 1200) throw new Error('Tenure must be between 1 and 1,200 months.');
}
export function standardLoan(p) {
  validateLoan(p);
  const scheduledEmi = p.emi > 0 ? p.emi : emiFor(p.principal,p.annualRatePct,p.tenureMonths);
  const rows=[]; let balance=p.principal, totalInterest=0, month=0;
  while (balance > 0.005 && month < 1200) {
    month++;
    const interest=balance*p.annualRatePct/1200;
    if (scheduledEmi <= interest && p.annualRatePct > 0) throw new Error('EMI does not cover monthly interest. Increase EMI or reduce the rate.');
    const payment=Math.min(balance+interest,scheduledEmi);
    const principalPaid=Math.min(balance,Math.max(0,payment-interest));
    balance=Math.max(0,balance-principalPaid); totalInterest+=interest;
    rows.push({month,date:dateISO(addMonths(parseDate(p.startDate),month-1,Number(p.emiDay||1))),opening:balance+principalPaid,emi:payment,interest,principal:principalPaid,odDeposit:0,sweep:0,closing:balance,odClosing:0});
  }
  if (balance > 0.005) throw new Error('Loan did not amortise within 1,200 months.');
  return {rows,emi:scheduledEmi,totalInterest,months:month,payoffDate:rows.at(-1)?.date,remaining:balance};
}
/* Daily reducing-balance model: deposits are credited on their selected calendar day; interest accrues daily on net eligible balance using actual/365 or actual/366. EMI is paid on the selected day, first payment on the selected EMI day in the start month (or the next month if that day has already passed). Tranche sweeps are evaluated after EMI on that same day. */
export function odLoan(p) {
  validateLoan(p);
  const start=parseDate(p.startDate), emi= p.emi>0?p.emi:emiFor(p.principal,p.annualRatePct,p.tenureMonths);
  const deposit=p.monthlyDeposit||0, initialOd=p.initialOd||0, buffer=p.minBuffer||0, tranche=p.trancheSize||0;
  const emiDay=Math.min(28,Math.max(1,Number(p.emiDay||5))), depositDay=Math.min(28,Math.max(1,Number(p.depositDay||1)));
  const interestBasis=p.dayCount==='actual365'?'365':'actual';
  const rows=[]; let principal=p.principal, od=initialOd, accrued=0, totalInterest=0, totalSwept=0, month=0, day=new Date(start), lastPayment=start, pendingDeposit=0;
  let nextEmi=addMonths(start,0,emiDay), nextDeposit=addMonths(start,0,depositDay);
  if (nextEmi < start) nextEmi=addMonths(nextEmi,1,emiDay);
  if (nextDeposit < start) nextDeposit=addMonths(nextDeposit,1,depositDay);
  let depositsTotal=0, guard=0, payoffDate=null;
  while (principal>0.005 && guard<365*100) {
    guard++;
    const iso=dateISO(day);
    let depositToday=0;
    if (iso===dateISO(nextDeposit)) { depositToday=deposit; od+=deposit; depositsTotal+=deposit; pendingDeposit+=depositToday; nextDeposit=addMonths(nextDeposit,1,depositDay); }
    const eligible=Math.min(principal,Math.max(0,od));
    const rate=p.annualRatePct/100;
    const denom=interestBasis==='365'?365:daysInYear(day);
    const dailyInterest=Math.max(0,principal-eligible)*rate/denom;
    accrued+=dailyInterest;
    let emiToday=0, principalPaid=0, interestPosted=0, sweep=0;
    if (iso===dateISO(nextEmi)) {
      month++; interestPosted=accrued; totalInterest+=interestPosted;
      const due=emi;
      if (due+0.0001 < interestPosted && p.shortfallMode==='stop') throw new Error(`EMI is insufficient on ${iso}: accrued interest is ₹${Math.round(interestPosted).toLocaleString('en-IN')}.`);
      const paid=Math.min(due,principal+interestPosted);
      const interestPaid=Math.min(interestPosted,paid);
      principalPaid=Math.min(principal,Math.max(0,paid-interestPaid));
      principal=Math.max(0,principal-principalPaid);
      accrued=Math.max(0,interestPosted-interestPaid);
      emiToday=paid;
      if (p.trancheEnabled && tranche>0 && principal>0) {
        const available=Math.max(0,od-buffer);
        const sweepAmount=Math.min(principal,available,Math.floor(available/tranche)*tranche);
        if (sweepAmount>0) { principal-=sweepAmount; od-=sweepAmount; sweep=sweepAmount; totalSwept+=sweep; }
      }
      if (p.fullPayoff && principal>0 && od>buffer) {
        const extra=Math.min(principal,od-buffer);
        if (extra>0) { principal-=extra; od-=extra; sweep+=extra; totalSwept+=extra; }
      }
      rows.push({month,date:iso,opening:principal+principalPaid+sweep,emi:emiToday,interest:interestPosted,principal:principalPaid,sweep,odDeposit:pendingDeposit,closing:principal,odClosing:od});
      pendingDeposit=0;
      lastPayment=day; nextEmi=addMonths(nextEmi,1,emiDay);
      if (principal<=0.005) payoffDate=iso;
    }
    if (principal<=0.005) break;
    day=new Date(day.getTime()+DAY_MS);
  }
  if (principal>0.005) throw new Error('Simulation exceeded 100 years. Check EMI, rate and assumptions.');
  return {rows,emi,totalInterest,months:month,payoffDate,remaining:principal,finalOd:od,totalSwept,depositsTotal,initialOd,netCashRemaining:od};
}
export function tranchePlan(p) { return odLoan({...p,trancheEnabled:true}); }
export function compareStrategies(p) {
  const commonEmi=p.emi>0?p.emi:emiFor(p.principal,p.annualRatePct,p.tenureMonths);
  const standard=standardLoan({...p,emi:commonEmi});
  const od=odLoan({...p,emi:commonEmi,trancheEnabled:false,fullPayoff:false});
  const tranche=tranchePlan({...p,emi:commonEmi,fullPayoff:false});
  return {standard,od,tranche,interestSavedOD:standard.totalInterest-od.totalInterest,interestSavedTranche:standard.totalInterest-tranche.totalInterest,monthsSavedOD:standard.months-od.months,monthsSavedTranche:standard.months-tranche.months};
}
export function runSelfTests() {
  const tests=[];
  const test=(name,fn)=>{try{fn();tests.push({name,ok:true});}catch(e){tests.push({name,ok:false,error:e.message});}};
  test('EMI formula reference',()=>{const v=emiFor(13500000,8.5,324);if(Math.abs(v-106436.84)>0.02)throw Error(`Expected ~106436.84, got ${v}`);});
  test('Comparison applies one EMI to all three strategies',()=>{const c=compareStrategies({principal:500000,annualRatePct:8,tenureMonths:60,startDate:'2028-01-01',emi:12000,initialOd:0,monthlyDeposit:0,minBuffer:0,trancheSize:10000,emiDay:5,depositDay:1});if(c.standard.emi!==12000||c.od.emi!==12000||c.tranche.emi!==12000)throw Error('Strategies do not share the same EMI');});
  test('Zero-interest amortisation',()=>{const r=standardLoan({principal:120000,annualRatePct:0,tenureMonths:12,startDate:'2028-01-01'});if(r.months!==12||Math.abs(r.totalInterest)>0.001)throw Error('Unexpected zero-rate result');});
  test('Standard schedule pays off',()=>{const r=standardLoan({principal:1000000,annualRatePct:8,tenureMonths:120,startDate:'2028-01-01'});if(r.remaining>0.01||r.months>120)throw Error('Schedule failed to amortise');});
  test('First EMI occurs in start month and start-date OD deposit is credited',()=>{const r=odLoan({principal:300000,annualRatePct:0,tenureMonths:36,startDate:'2028-01-01',initialOd:0,monthlyDeposit:1000,emi:10000,depositDay:1,emiDay:5,trancheEnabled:false});if(r.rows[0]?.date!=='2028-01-05'||r.rows[0]?.odDeposit!==1000)throw Error('Expected Jan 1 deposit and Jan 5 first EMI');});
  test('Daily OD offset reduces interest',()=>{const base=odLoan({principal:1000000,annualRatePct:8,tenureMonths:120,startDate:'2028-01-01',initialOd:0,monthlyDeposit:0,emi:12132,trancheEnabled:false});const off=odLoan({principal:1000000,annualRatePct:8,tenureMonths:120,startDate:'2028-01-01',initialOd:200000,monthlyDeposit:0,emi:12132,trancheEnabled:false});if(!(off.totalInterest<base.totalInterest))throw Error('OD did not reduce interest');});
  test('Monthly deposit ledger totals',()=>{const r=odLoan({principal:300000,annualRatePct:0,tenureMonths:36,startDate:'2028-01-01',initialOd:0,monthlyDeposit:1000,emi:10000,depositDay:1,emiDay:5,trancheEnabled:false});const ledgerDeposits=r.rows.reduce((sum,row)=>sum+row.odDeposit,0);if(r.depositsTotal<11000)throw Error('Expected at least 11 monthly deposits');if(Math.abs(ledgerDeposits-r.depositsTotal)>0.001)throw Error(`Ledger deposits (${ledgerDeposits}) do not match credited deposits (${r.depositsTotal})`);if(r.rows[0]?.date!=='2028-01-05'||r.rows[0]?.odDeposit!==1000)throw Error(`Expected first EMI on 2028-01-05 and one start-date deposit; got ${r.rows[0]?.date} / ${r.rows[0]?.odDeposit}`);});
  test('Tranche sweeps respect buffer',()=>{const r=tranchePlan({principal:1000000,annualRatePct:0,tenureMonths:120,startDate:'2028-01-01',initialOd:500000,monthlyDeposit:100000,emi:10000,minBuffer:100000,trancheSize:100000,depositDay:1,emiDay:5});if(r.rows.some(x=>x.odClosing<0))throw Error('OD went negative');if(r.totalSwept<=0)throw Error('No tranche swept');});
  return tests;
}
