import test from "node:test";
import assert from "node:assert/strict";
import {MockAdapter} from "../../dist/extension/src/adapter/mock.js";
import {project} from "../../dist/extension/src/adapter/types.js";
test("subscribe, update, unsubscribe and cleanup",()=>{
 const a=new MockAdapter();let n=0;const off=a.subscribe(()=>n++);
 a.setState({status:"unavailable",reason:"test"});assert.equal(n,1);
 off();a.setState({status:"unavailable",reason:"next"});assert.equal(n,1);
 a.dispose();assert.throws(()=>a.subscribe(()=>{}));assert.throws(()=>a.setState({status:"unavailable",reason:"x"}));
});
test("affine viewport supports pan/zoom/rotation",()=>{
 assert.deepEqual(project({x:10,y:20},{a:0,b:2,c:-2,d:0,e:100,f:50}),{x:60,y:70});
});
test("mock rejects non-mock data",()=>{
 assert.throws(()=>new MockAdapter({source:"live"}));
});
