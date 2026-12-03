import {describe,expect,it} from 'vitest';
import {scoreLevelForPillar} from './score-level';
describe('pillar advice boundaries shared by web and PDF',()=>{
 it.each([[1,'low'],[2.2,'low'],[2.3,'medium'],[3.6,'medium'],[3.7,'high'],[5,'high']] as const)('%s selects %s', (score,level)=>expect(scoreLevelForPillar(score)).toBe(level));
});
