// Injected as a self-contained function into the already user-authorized main document.
export function extractSelectedSection(){
 const url=location.href,title=document.title,selection=window.getSelection();
 const unresolved=(reason,excerpt='')=>({url,title,excerpt,sectionLocator:{status:'UNRESOLVED',headingText:null,anchor:null,reason}});
 if(!selection||selection.rangeCount!==1||selection.isCollapsed)return unresolved('NO_SINGLE_RANGE');
 const range=selection.getRangeAt(0),excerpt=selection.toString();
 const asElement=n=>n.nodeType===Node.ELEMENT_NODE?n:n.parentElement;
 const visible=e=>{
   if(!e?.getClientRects().length)return false;
   for(let n=e;n;n=n.parentElement){
     const css=window.getComputedStyle(n);
     if(n.hidden||n.getAttribute('aria-hidden')==='true'||css.visibility==='hidden'||css.visibility==='collapse'||css.display==='none'||css.contentVisibility==='hidden')return false;
   }
   return true;
 };
 const start=asElement(range.startContainer),end=asElement(range.endContainer);
 if(!start||!end||!excerpt.trim())return unresolved('NO_SINGLE_RANGE',excerpt);
 if(!visible(start)||!visible(end)||start.getRootNode()!==document||end.getRootNode()!==document||start.closest('input,textarea,[contenteditable]')||end.closest('input,textarea,[contenteditable]'))return unresolved('UNSUPPORTED_RANGE');
 if(new URL(url).search)return unresolved('QUERY_BOUND_URL',excerpt);
 const roots=[...document.querySelectorAll('main,[role="main"]')].filter(visible);
 if(roots.length!==1||!roots[0].contains(start)||!roots[0].contains(end)){
   const current=new URL(url);
   const anchor=current.hash.slice(1);
   // Legacy TechDocs pages may lack semantic main/section containers. The user must
   // already be at an explicit fragment; never infer a nearest heading.
   if(roots.length!==0||current.hostname!=='techdocs.zebra.com'||current.search||! /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/.test(anchor))return unresolved('NO_UNIQUE_MAIN',excerpt);
   const matching=[...document.querySelectorAll('[id]')].filter(e=>e.id===anchor);
   if(matching.length!==1)return unresolved('NON_UNIQUE_ANCHOR',excerpt);
   const h=matching[0],parent=h.parentElement,headingText=h.textContent?.trim();
   if(!parent||!/^H[1-6]$/.test(h.tagName)||!visible(h)||!headingText||new TextEncoder().encode(headingText).length>512||h.closest('nav,header,footer,aside,[role="navigation"]')||!Array.from(h.querySelectorAll('a[href]')).some(a=>a.getAttribute('href')==='#'+anchor))return unresolved('INVALID_HEADING',excerpt);
   const blocks=[];
   for(let e=h.nextElementSibling;e&&!/^H[1-6]$/.test(e.tagName);e=e.nextElementSibling){
     if(e.matches('section,article,[role="region"],nav,header,footer,aside')||e.querySelector('h1,h2,h3,h4,h5,h6,section,article,[role="region"],nav,header,footer,aside'))break;
     blocks.push(e);
   }
   // Some native selections express exact whole sibling blocks using parent offsets.
   // Only admit a contiguous slice of the already bounded sibling blocks; never infer
   // a nearest heading, skip hidden elements, or substitute a neighbouring text node.
   let contained=blocks.some(e=>e.contains(start))&&blocks.some(e=>e.contains(end));
   if(!contained&&range.startContainer===parent&&range.endContainer===parent&&
      parent.nodeType===Node.ELEMENT_NODE&&Number.isInteger(range.startOffset)&&Number.isInteger(range.endOffset)){
     const nodes=Array.from(parent.childNodes??[]);
     const lo=range.startOffset,hi=range.endOffset;
     if(lo>=0&&hi>lo&&hi<=nodes.length){
       const selectedNodes=nodes.slice(lo,hi);
       const selectedBlocks=selectedNodes.filter(n=>n.nodeType===Node.ELEMENT_NODE);
       contained=selectedBlocks.length>0&&selectedNodes.every(n=>n.nodeType===Node.ELEMENT_NODE?
          blocks.includes(n)&&/^(P|OL|UL|PRE)$/.test(n.tagName)&&visible(n)&&!n.matches("input,textarea,[contenteditable]")&&!n.querySelector("input,textarea,[contenteditable],iframe,object,embed,script,style,[hidden],[aria-hidden=true]"):n.nodeType===Node.TEXT_NODE&&!n.textContent.trim())&&
          selectedNodes[0]===selectedBlocks[0]&&selectedNodes.at(-1)===selectedBlocks.at(-1)&&
          selectedBlocks.every((n,i)=>i===0||blocks.indexOf(n)===blocks.indexOf(selectedBlocks[i-1])+1);
     }
   }
   if(!contained||range.intersectsNode(h))return unresolved('CROSS_SECTION_OR_HEADING',excerpt);
   return {url,title,excerpt,sectionLocator:{status:'DOM_SECTION_BOUND',headingText,anchor,reason:'EXPLICIT_URL_FRAGMENT_SIBLING_BLOCK'}};
 }
 const selector='section[aria-labelledby],[role="region"][aria-labelledby]';
 const a=start.closest(selector),b=end.closest(selector);
 if(!a||a!==b||!roots[0].contains(a))return unresolved('NO_EXPLICIT_SECTION',excerpt);
 const anchor=a.getAttribute('aria-labelledby')?.trim();
 if(!anchor||! /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/.test(anchor))return unresolved('INVALID_ANCHOR',excerpt);
 const matching=[...document.querySelectorAll('[id]')].filter(e=>e.id===anchor);
 if(matching.length!==1)return unresolved('NON_UNIQUE_ANCHOR',excerpt);
 const heading=matching[0];
 if(!a.contains(heading)||heading.closest(selector)!==a||heading.closest('section,article,[role="region"]')!==a||!/^H[1-6]$/.test(heading.tagName)||!visible(heading)||!heading.textContent?.trim())return unresolved('INVALID_HEADING',excerpt);
 // A selection spanning any heading or nested labelled section is not a single explicit section excerpt.
 if([...a.querySelectorAll('h1,h2,h3,h4,h5,h6,section,article,[role="region"]')].some(n=>range.intersectsNode(n)))return unresolved('CROSS_SECTION_OR_HEADING',excerpt);
 const headingText=heading.textContent.trim();
 if(new TextEncoder().encode(headingText).length>512)return unresolved('INVALID_HEADING',excerpt);
 return {url,title,excerpt,sectionLocator:{status:'DOM_SECTION_BOUND',headingText,anchor,reason:'EXPLICIT_LABELLED_SECTION'}};
}
