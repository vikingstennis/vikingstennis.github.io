import {startUTC} from './calendar.mjs';
import {matchDayState} from './season-features.mjs';

const TTL=30*60_000;
const ENDPOINT='https://api.open-meteo.com/v1/forecast';
const chicagoDay=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
const variables=['temperature_2m','precipitation_probability','wind_speed_10m','weather_code'];

export function daysUntilMatch(match,now=new Date()){
 if(match?.status!=='scheduled'||match.timeZone!=='America/Chicago'||!match.time||!/^\d{4}-\d{2}-\d{2}$/.test(match.date??'')||!Number.isFinite(now.getTime()))return null;
 try{startUTC(match);}catch{return null;}
 const parts=Object.fromEntries(chicagoDay.formatToParts(now).map(({type,value})=>[type,value]));
 return (Date.parse(match.date+'T00:00:00Z')-Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)))/86_400_000;
}

function forecastTarget(match,now){
 const days=daysUntilMatch(match,now);
 if(days===null||days<0||days>3||(days===0&&!matchDayState(match,now)))return null;
 const {latitude,longitude}=match;
 if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)return null;
 // Match timestamps are Chicago local; selecting the forecast in UTC also handles DST changes.
 const hour=startUTC(match).toISOString().slice(0,13)+':00';
 return {latitude,longitude,hour};
}

export function matchWeatherMarkup(match,now){
 return forecastTarget(match,now)?'<p class="next-weather" data-match-weather><span data-match-weather-content hidden><span data-match-weather-icon aria-hidden="true"></span> <span data-match-weather-reading></span> <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a></span></p>':'';
}

function forecastFrom(payload,hour){
 const data=payload?.hourly;
 const i=Array.isArray(data?.time)?data.time.indexOf(hour):-1;
 if(i<0)return null;
 const [temperature,rain,wind,code]=variables.map(key=>Array.isArray(data[key])?data[key][i]:null);
 if(![temperature,rain,wind,code].every(Number.isFinite)||rain<0||rain>100||wind<0||!Number.isInteger(code))return null;
 return {temperature:Math.round(temperature),rain:Math.round(rain),wind:Math.round(wind),code};
}

export function createMatchForecastLoader({request=(...args)=>fetch(...args),clock=()=>Date.now()}={}){
 const cache=new Map(),pending=new Map();
 return async (match,now)=>{
  const target=forecastTarget(match,now);
  if(!target)return null;
  const {latitude,longitude,hour}=target;
  const key=latitude+'|'+longitude;
  const stamp=clock();
  for(const [cachedKey,entry] of cache)if(stamp>=entry.at+TTL)cache.delete(cachedKey);
  const cached=cache.get(key);
  if(cached)return forecastFrom(cached.payload,hour);
  if(!pending.has(key)){
   const url=new URL(ENDPOINT);
   url.search=new URLSearchParams({latitude:String(latitude),longitude:String(longitude),hourly:variables.join(','),temperature_unit:'fahrenheit',wind_speed_unit:'mph',timezone:'GMT',forecast_days:'5',past_days:'1'}).toString();
   const loading=Promise.resolve().then(async()=>{
    try{
     const response=await request(url,{credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'});
     if(!response.ok)return null;
     const payload=await response.json();
     if(!Array.isArray(payload?.hourly?.time))return null;
     cache.set(key,{at:clock(),payload});
     return payload;
    }catch{return null;}
   }).finally(()=>pending.delete(key));
   pending.set(key,loading);
  }
  return forecastFrom(await pending.get(key),hour);
 };
}

function weatherIcon(code){
 if(code===0)return ['\u2600\uFE0F','Clear'];
 if(code===1||code===2)return ['\u26C5','Partly cloudy'];
 if(code===3)return ['\u2601\uFE0F','Overcast'];
 if(code===45||code===48)return ['\uD83C\uDF2B\uFE0F','Fog'];
 if(code>=95)return ['\u26C8\uFE0F','Thunderstorms'];
 if((code>=71&&code<=77)||code===85||code===86)return ['\u2744\uFE0F','Snow'];
 if(code>=51)return ['\uD83C\uDF27\uFE0F','Rain'];
 return ['\u2601\uFE0F','Weather'];
}
const loadForecast=createMatchForecastLoader();
const slotRequest=new WeakMap();
export async function refreshMatchWeather(slot,match,now=new Date()){
 if(!slot)return;
 const target=forecastTarget(match,now);
 const content=slot.querySelector('[data-match-weather-content]');
 const icon=slot.querySelector('[data-match-weather-icon]');
 const reading=slot.querySelector('[data-match-weather-reading]');
 if(!content||!icon||!reading)return;
 const update={};
 slotRequest.set(slot,update);
 const forecast=target?await loadForecast(match,now):null;
 if(!slot.isConnected||slotRequest.get(slot)!==update)return;
 content.hidden=!forecast;
 if(!forecast){delete slot.dataset.ready;return;}
 const [glyph,description]=weatherIcon(forecast.code);
 const text=forecast.temperature+'\u00B0F \u00B7 '+forecast.rain+'% rain \u00B7 '+forecast.wind+' mph wind';
 if(icon.textContent!==glyph)icon.textContent=glyph;
 icon.title=description;
 if(reading.textContent!==text)reading.textContent=text;
 slot.dataset.ready='true';
}
