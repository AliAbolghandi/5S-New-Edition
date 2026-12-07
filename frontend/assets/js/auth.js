(function(){
"use strict";
const API_BASE_URL="http://127.0.0.1:3000";
async function request(path,options={}){
 const response=await fetch(API_BASE_URL+path,{...options,credentials:"include",headers:{...(options.body?{"Content-Type":"application/json"}:{}),...(options.headers||{})}});
 let result={};try{result=await response.json();}catch{}
 if(!response.ok){const error=new Error(result.message||"ارتباط با سرویس احراز هویت ناموفق بود.");error.status=response.status;throw error;}
 return result;
}
window.AuthClient=Object.freeze({
 login:(phoneNumber,password)=>request("/auth/login",{method:"POST",body:JSON.stringify({phoneNumber,password})}),
 me:()=>request("/auth/me",{method:"GET"}),
 logout:()=>request("/auth/logout",{method:"POST"}),
 request:(path,options={})=>request(path,options)
});
})();
