import {LocalLabel} from '@/components/LocalLabel';
import pic0 from './samples/1.webp';
import pic1 from './samples/2.webp';
import pic2 from './samples/3.webp';
import pic3 from './samples/4.webp';
import pic4 from './samples/5.webp';
import pic5 from './samples/6.webp';
const samples=[pic0,pic1,pic2,pic3,pic4,pic5];
export function sampleFor(id:string){
  return /^22222222-2222-4222-8222-22222222220[1-6]$/.test(id)?samples[Number(id.slice(-1))-1].src:null;
}
export function SamplePhoto({src}:{src:string}){
  return <div className="col gap-2">
    <img className="pb-detail-image" src={src} alt="AI-generated sample property"/>
    <span className="sm muted"><LocalLabel text={"Demo listing · AI-generated image"}/></span>
  </div>;
}
