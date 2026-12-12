import React from "react";

export function hoursStatus(date){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short',hour:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
 const i=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(parts.weekday);
 const hour=Number(parts.hour),start=i===0?9:8,end=i===0?14:i===6?16:18;
 if(hour>=start&&hour<end)return 'Open now · Closes at '+(end-12)+' PM';
 return 'Closed · Opens '+(hour<start?'at '+start:'tomorrow at '+(i===6?9:8))+' AM';
}
function useShopTime(){
 // The static page must never advertise yesterday's opening status.
 const [date,setDate]=React.useState(null);
 React.useEffect(()=>{const update=()=>setDate(new Date());update();const timer=setInterval(update,30000);return()=>clearInterval(timer)},[]);
 return date;
}
export function OpenStatus(){
 const date=useShopTime();
 return <div className="shop-status font-body text-white font-semibold mb-4">{date ? <>{hoursStatus(date)} <span className="text-sm text-gray-400">Chicago time</span></> : '5112 N Lincoln Ave, Chicago'}</div>;
}
const Hours = ({ compact = false }) => {
  const hours = [
    { day: "Sun", full: "Sunday", time: "9:00 AM – 2:00 PM" },
    { day: "Mon", full: "Monday", time: "8:00 AM – 6:00 PM" },
    { day: "Tue", full: "Tuesday", time: "8:00 AM – 6:00 PM" },
    { day: "Wed", full: "Wednesday", time: "8:00 AM – 6:00 PM" },
    { day: "Thu", full: "Thursday", time: "8:00 AM – 6:00 PM" },
    { day: "Fri", full: "Friday", time: "8:00 AM – 6:00 PM" },
    { day: "Sat", full: "Saturday", time: "8:00 AM – 4:00 PM" },
  ];

  const currentDay = useShopTime()?.toLocaleString("en-US", { timeZone:"America/Chicago",weekday: "short" });

  if (compact) {
    return (
      <div className="space-y-2">
        {hours.map((h) => (
          <div
            key={h.day}
            className={`flex justify-between text-sm font-body ${
              h.day === currentDay
                ? "text-tire-red font-semibold"
                : "text-gray-400"
            }`}
          >
            <span>{h.full}</span>
            <span>{h.time}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap justify-center gap-3">
      {hours.map((h) => (
        <div
          key={h.day}
          className={`rounded-sm px-4 py-3 text-center min-w-[100px] transition-all duration-200 ${
            h.day === currentDay
              ? "bg-tire-red text-white shadow-lg shadow-red-900/30"
              : "bg-tire-gray-dark text-gray-300 border border-tire-gray-light"
          }`}
        >
          <div className="font-heading text-sm font-bold uppercase tracking-wider">
            {h.day}
          </div>
          <div className="font-body text-xs mt-1 opacity-80">{h.time}</div>
        </div>
      ))}
    </div>
  );
};

export default Hours;
