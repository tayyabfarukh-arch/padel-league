export default function Loading() {
  return <div role="status" aria-label="Loading page" className="space-y-5 motion-safe:animate-pulse" style={{paddingBlock:16}}>
    <div style={{background:"var(--raised)",width:"38%",height:24,borderRadius:8}} />
    <div style={{background:"var(--panel)",height:132,borderRadius:18}} />
    {[75,56,68,43].map(width=><div key={width} aria-hidden="true" className="flex items-center gap-4">
      <div style={{height:42,width:42,borderRadius:"50%",background:"var(--raised)"}}/>
      <div style={{height:15,width:width+"%",background:"var(--panel)",borderRadius:6}}/>
    </div>)}
  </div>;
}
