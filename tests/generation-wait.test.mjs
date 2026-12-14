import test from 'node:test';
import assert from 'node:assert/strict';
import {generationWait} from '../src/lib/generation-wait.mjs';

const at=seconds=>new Date(1797202693680+seconds*1000).toISOString();
const job={status:'running',phase:'connecting',createdAt:at(0),submittedAt:at(0),receivedBytes:0};

test('slow response is a UI warning, never a decision on sending or billing',()=>{
  assert.equal(generationWait(job,44).slow,undefined);
  assert.equal(generationWait(job,45).label,'响应偏慢');
  assert.match(generationWait(job,476).hint,/未收到响应头/);
  assert.equal(generationWait({...job,status:'failed'},600),null);
  assert.equal(generationWait({...job,phase:'saving'},500),null);
  assert.equal(generationWait({...job,phase:'reconnecting'},80).label,'正在重连');
  assert.equal(generationWait(job,200,'后台查询中').line,'正在查询原任务，请勿重复提交');
});
test('each batch child, header and response chunk resets its own warning clock',()=>{
  const child={...job,submittedAt:at(100),batch:{activeIndex:2}};
  assert.equal(generationWait(child,120).label,'等待响应');
  const header={...child,phase:'waiting_result',headersAt:at(145)};
  assert.equal(generationWait(header,148).line,'网关已回应，等待图片');
  assert.match(generationWait(header,190).line,/尚未收到图片/);
  const chunk={...header,phase:'receiving',receivedBytes:1048576,lastByteAt:at(195)};
  assert.equal(generationWait(chunk,200).label,'接收中');
  assert.match(generationWait(chunk,252).line,/接收停滞/);
});
