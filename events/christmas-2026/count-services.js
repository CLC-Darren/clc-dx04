export const schedule=[['2026-12-05','12/05（六）'],['2026-12-06','12/06（日）'],['2026-12-12','12/12（六）'],['2026-12-13','12/13（日）'],['2026-12-19','12/19（六）宏匯'],['2026-12-20','12/20（日）宏匯'],['2026-12-26','12/26（六）'],['2026-12-27','12/27（日）']];

export const countServicesByBranch={
  '江翠':['青崇','晚崇','主日第一堂','主日第二堂','主日第三堂'],
  '新莊':['青崇','主日第一堂','主日第二堂'],
  '林口':['青崇','主日第一堂','主日第二堂']
};

export const countReportBranches = { jiangcui: '江翠', linkou: '林口', xinzhuang: '新莊' };

const reportingWeeks = schedule
  .filter(([, label], index) => index % 2 === 1 && !label.includes('宏匯'))
  .map(([sunday]) => {
    const cutoff = Date.parse(sunday + 'T14:00:00+08:00');
    const saturday = schedule[schedule.findIndex(([date]) => date === sunday) - 1][0];
    return { saturday, sunday, cutoff, end: Date.parse(sunday + 'T00:00:00+08:00') + 86400000 };
  });

export function missingCountServices(reports, now = Date.now()) {
  const week = reportingWeeks.find(({ cutoff, end }) => now >= cutoff && now < end);
  if (!week) return {};
  return Object.fromEntries(Object.entries(countServicesByBranch).map(([branch, services]) => {
    const reported = new Set(reports.filter(row =>
      row.branch === branch && (row.date === week.saturday || row.date === week.sunday)
    ).map(row => row.service));
    return [branch, services.filter(service => !reported.has(service))];
  }));
}

// Fixed weekend slots; the Honghui joint celebration is not a branch-reporting week.
const DAY_MS=86400000;
export function expectedCountSlots(branch){
  const services=countServicesByBranch[branch]??[];
  return schedule.flatMap(([date,label],index)=>{
    if(label.includes('宏匯'))return [];
    const week=Math.floor(index/2)+1,isSunday=index%2===1;
    // Only a calendar date is recorded, so allow 24 hours after the end of that local date.
    const overdueAt=Date.parse(date+'T00:00:00+08:00')+2*DAY_MS;
    return services.filter(service=>service.startsWith('主日')===isSunday).map(service=>({week,date,service,overdueAt}));
  });
}
export function missingCountSlots(branch,reports,now=Date.now()){
  const reported=new Set(reports.filter(row=>row.branch===branch).map(row=>row.date+'|'+row.service));
  return expectedCountSlots(branch).filter(slot=>!reported.has(slot.date+'|'+slot.service)).map(slot=>({...slot,overdue:now>=slot.overdueAt}));
}
