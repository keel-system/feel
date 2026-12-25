// feel-angular visto por los comandos compartidos (feel-core, gen/code/commands.js).
import { GENERATOR, SKILL, SUPPORTED_DSL, packageVersion, projectDirFor } from './assets.js';
import { ANGULAR_TARGET } from './evolution.js';
import { projectPlan } from './plan.js';
import { STACK_QUESTIONS } from './stack.js';
import { locateUi } from './ui-source.js';
import { scaffoldApp } from '../scaffold/index.js';

export const generator = {
  name: GENERATOR,
  version: packageVersion(),
  supportedDsl: SUPPORTED_DSL,
  skill: SKILL,
  stackQuestions: STACK_QUESTIONS,
  locateUi,
  projectDirFor,
  scaffoldApp,
  projectPlan,
  evolutionTarget: ANGULAR_TARGET
};
