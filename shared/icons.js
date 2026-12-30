const paths={
 home:'M3 10 12 3 21 10V21H15V14H9V21H3Z',
 tiles:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 chart:'M4 20V10m8 10V4m8 16v-7',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 save:'M5 21V5Q5 3 7 3H17Q19 3 19 5V21L12 16Z',
 book:'M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20',
 cards:'M8 4h11q2 0 2 2v11q0 2-2 2H8q-2 0-2-2V6q0-2 2-2ZM3 8l-1 11q0 2 2 2l12 1M11 10h5m-5 4h3',
 edit:'M4 15 16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1ZM14 5l5 5M4 15l5 5M14 21h7',
 review:'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',
 exam:'M8 5H6q-2 0-2 2v12q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-2M9 3h6v4H9zM8 14l3 3 5-6',
 right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
 x:'M6 6l12 12M6 18 18 6',check:'m4 12 5 5L20 6',time:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 7v5l3 2',
 lang:'M2 5h12M8 3v2m4 0Q10 14 3 17m2-9q1 4 6 7m1 6 5-12 5 12m-8-4h6',
 down:'m6 9 6 6 6-6',up:'M12 20V4m-6 6 6-6 6 6',download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',info:'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 11v5m0-9v.4',
}
export const icon=(name,size=21,fill=false)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="${fill?'currentColor':'none'}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
