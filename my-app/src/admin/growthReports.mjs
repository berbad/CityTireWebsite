export const STATUS_LABELS={not_started:'Not started',in_progress:'In progress',completed:'Completed',skipped:'Skipped'};
export const effortLabel=value=>({under_30_minutes:'Under 30 minutes',about_one_hour:'About one hour',unknown:'Time needed is uncertain'}[value]||'Time needed is uncertain');
export function reportDate(value){const date=new Date(`${value}T12:00:00Z`);return Number.isFinite(date.getTime())?date.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'}):'Date unavailable';}
export function factValue(fact){return typeof fact.value==='number'&&Number.isFinite(fact.value)?`${fact.value.toLocaleString('en-US',{maximumFractionDigits:1})}${fact.unit==='percent'?'%':''}`:'—';}
export function evidenceReason(reason){return ({source_unavailable:'Website sync was unavailable when this report was checked.',invalid_source:'A valid website connection is needed before reports can run.',no_activity:'Both weeks recorded no activity, so there is no useful comparison yet.',unfinished_actions:'Your existing recommendations already cover the available topics. Review their status before adding more.',stale:'The website data needs a fresh update before a comparison can be made.',not_connected:'Connect website analytics to begin collecting evidence.'})[reason]||'A comparison needs two complete weeks of reliable website data. Missing days stay blank.';}

export const reportTimestamp=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})+' Chicago time':'Not yet recorded';
export function reportIssue(health){const reason=health?.current?.reason;return reason==='website_delayed'?'Monday’s website data was incomplete. The report will try again Tuesday.':reason==='missed_schedule'?'This week’s scheduled report is overdue. Check the AWS schedule.':reason==='unauthorized'?'Reconnect OpenAI: the report credential was rejected. Reports need a valid connection before they can resume.':reason==='provider_rejected'?'OpenAI could not accept the report request. Review the connection and account access before the next report.':health?.current?.status==='budget_limited'?'The monthly report budget is fully reserved. Reports can resume next month.':health?.current?.status==='unavailable'?'The latest report could not be validated. The next scheduled week can try again.':'The latest update is delayed. Any earlier report below keeps its original date.';}

export function googleWeek(rows,start,end){
 const week=rows.filter(row=>row.date>=start&&row.date<=end);
 const counts={};
 for(const metric of ['maps','search','calls','directions','website']){
   counts[metric]=week.length===7&&new Set(week.map(row=>row.date)).size===7&&week.every(row=>Number.isSafeInteger(row[metric])&&row[metric]>=0)?week.reduce((n,row)=>n+row[metric],0):null;
 }
 return counts;
}
