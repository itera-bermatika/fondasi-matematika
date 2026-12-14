import {DatabaseSync} from 'node:sqlite';
import {QUOTA_SCHEMA} from '../../workers/tutor-worker.mjs';
export function memoryDb(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(QUOTA_SCHEMA);
 return {sqlite,prepare(sql){return {bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)||null;},async run(){return sqlite.prepare(sql).run(...args);}}}}}};
}
