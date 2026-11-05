import { describe, it, expect } from 'vitest';

import {
  VpcrCommentDraft,
  VpcrDiffLineKind,
  VpcrDiffLine,
  VpcrDecision,
  VpcrFileInput,
  VpcrFileStatus,
  VpcrPrPart,
  VpcrReviewChallengeAuthoringResponse,
  VpcrReviewChallengeRequest,
  VpcrReviewCommentInput,
  VpcrReviewSubmissionRequest,
  VpcrSide,
  VpcrSeverity,
  VpcrTargetType,
  VpcrContentStatus,
  VpcrBranchRole,
} from './vpcr.models';

describe('VPCR models', () => {
  describe('VpcrDecision', () => {
    it('should have APPROVE, REQUEST_CHANGES, COMMENT_ONLY', () => {
      const decisions: VpcrDecision[] = ['APPROVE', 'REQUEST_CHANGES', 'COMMENT_ONLY'];
      expect(decisions).toHaveLength(3);
      expect(decisions).toContain('APPROVE');
      expect(decisions).toContain('REQUEST_CHANGES');
      expect(decisions).toContain('COMMENT_ONLY');
    });
  });

  describe('VpcrSeverity', () => {
    it('should have BLOCKER, MAJOR, MINOR, SUGGESTION', () => {
      const severities: VpcrSeverity[] = ['BLOCKER', 'MAJOR', 'MINOR', 'SUGGESTION'];
      expect(severities).toHaveLength(4);
    });
  });

  describe('VpcrSide', () => {
    it('should have OLD and NEW', () => {
      const sides: VpcrSide[] = ['OLD', 'NEW'];
      expect(sides).toHaveLength(2);
    });
  });

  describe('VpcrTargetType', () => {
    it('should have FILE and PR_MESSAGE', () => {
      const types: VpcrTargetType[] = ['FILE', 'PR_MESSAGE'];
      expect(types).toHaveLength(2);
    });
  });

  describe('VpcrPrPart', () => {
    it('should have TITLE, DESCRIPTION, BRANCH, GENERAL', () => {
      const parts: VpcrPrPart[] = ['TITLE', 'DESCRIPTION', 'BRANCH', 'GENERAL'];
      expect(parts).toHaveLength(4);
    });
  });

  describe('VpcrBranchRole', () => {
    it('should have SOURCE and TARGET', () => {
      const roles: VpcrBranchRole[] = ['SOURCE', 'TARGET'];
      expect(roles).toHaveLength(2);
    });
  });

  describe('VpcrFileStatus', () => {
    it('should have ADDED, REMOVED, MODIFIED, UNCHANGED', () => {
      const statuses: VpcrFileStatus[] = ['ADDED', 'REMOVED', 'MODIFIED', 'UNCHANGED'];
      expect(statuses).toHaveLength(4);
    });
  });

  describe('VpcrDiffLineKind', () => {
    it('should have ADD, DEL, CTX', () => {
      const kinds: VpcrDiffLineKind[] = ['ADD', 'DEL', 'CTX'];
      expect(kinds).toHaveLength(3);
    });
  });

  describe('VpcrContentStatus', () => {
    it('should have DRAFT and READY', () => {
      const statuses: VpcrContentStatus[] = ['DRAFT', 'READY'];
      expect(statuses).toHaveLength(2);
    });
  });

  describe('VpcrReviewChallengeRequest', () => {
    const request: VpcrReviewChallengeRequest = {
      title: 'Desafío',
      statement: 'Revisá el código',
      pullRequest: {
        number: 1,
        title: 'Fix',
        description: 'Fix bug',
        author: 'prof-1',
        state: 'OPEN',
        headBranch: 'fix/bug',
        baseBranch: 'main',
      },
      conventions: ['Convención 1'],
      language: 'JAVA',
      contentLanguage: 'es',
      evaluationConfigRef: null,
      lockVersion: null,
      files: [
        {
          path: 'src/Main.java',
          originalContent: 'original',
          modifiedContent: 'modified',
        },
      ],
      expectedFindings: [
        {
          title: 'Hallazgo esperado',
          severity: 'MAJOR',
          filePath: 'src/Main.java',
          anchors: [
            {
              side: 'NEW',
              startLine: 10,
              endLine: 20,
              diffHash: 'hash-1',
              fingerprint: 'fingerprint-1',
            },
          ],
          explanation: 'Buscá este bug',
        },
      ],
    };

    it('should have all required fields', () => {
      expect(request.title).toBe('Desafío');
      expect(request.statement).toBe('Revisá el código');
      expect(request.pullRequest.number).toBe(1);
      expect(request.files).toHaveLength(1);
      expect(request.expectedFindings).toHaveLength(1);
    });

    it('should have file input with path and contents', () => {
      const file = request.files[0];
      expect(file.path).toBe('src/Main.java');
      expect(file.originalContent).toBe('original');
      expect(file.modifiedContent).toBe('modified');
    });

    it('should have expected finding with anchors', () => {
      const finding = request.expectedFindings![0];
      expect(finding.title).toBe('Hallazgo esperado');
      expect(finding.severity).toBe('MAJOR');
      expect(finding.anchors).toHaveLength(1);
      expect(finding.anchors![0].side).toBe('NEW');
      expect(finding.anchors![0].startLine).toBe(10);
      expect(finding.anchors![0].endLine).toBe(20);
    });
  });

  describe('VpcrReviewChallengeAuthoringResponse', () => {
    const response: VpcrReviewChallengeAuthoringResponse = {
      title: 'Desafío',
      statement: 'Revisá el código',
      language: 'JAVA',
      contentLanguage: 'es',
      pullRequest: {
        number: 1,
        title: 'Fix',
        description: 'Fix bug',
        author: 'prof-1',
        state: 'OPEN',
        headBranch: 'fix/bug',
        baseBranch: 'main',
      },
      conventions: ['Convención 1'],
      files: [
        {
          path: 'src/Main.java',
          originalContent: 'original',
          modifiedContent: 'modified',
        },
      ],
      evaluationConfigRef: null,
      contentVersionId: 'v-1',
      versionNumber: 1,
      lockVersion: 0,
      status: 'READY',
      contentHash: 'hash-123',
      problems: [],
      warnings: [],
      expectedFindings: [],
    };

    it('should have all response fields', () => {
      expect(response.status).toBe('READY');
      expect(response.versionNumber).toBe(1);
      expect(response.lockVersion).toBe(0);
      expect(response.contentVersionId).toBe('v-1');
      expect(response.contentHash).toBe('hash-123');
      expect(response.problems).toEqual([]);
      expect(response.warnings).toEqual([]);
      expect(response.expectedFindings).toEqual([]);
    });
  });

  describe('VpcrReviewSubmissionRequest', () => {
    const request: VpcrReviewSubmissionRequest = {
      summary: 'Resumen de la revisión',
      decision: 'APPROVE',
      comments: [
        {
          filePath: 'src/Main.java',
          targetType: 'FILE',
          startLine: 1,
          endLine: 5,
          side: 'NEW',
          prPart: null,
          branchRole: null,
          severity: 'MINOR',
          body: 'Se ve bien',
          suggestedFix: null,
        },
      ],
    };

    it('should have summary, decision, and comments', () => {
      expect(request.summary).toBe('Resumen de la revisión');
      expect(request.decision).toBe('APPROVE');
      expect(request.comments).toHaveLength(1);
    });

    it('should have comment with file and line range', () => {
      const comment = request.comments[0];
      expect(comment.filePath).toBe('src/Main.java');
      expect(comment.startLine).toBe(1);
      expect(comment.endLine).toBe(5);
      expect(comment.side).toBe('NEW');
      expect(comment.severity).toBe('MINOR');
    });
  });

  describe('VpcrReviewCommentInput', () => {
    const comment: VpcrReviewCommentInput = {
      filePath: 'src/Main.java',
      targetType: 'FILE',
      startLine: 10,
      endLine: 15,
      side: 'NEW',
      prPart: null,
      branchRole: null,
      severity: 'MAJOR',
      body: 'Bug encontrado',
      suggestedFix: 'Usar null check',
    };

    it('should have all comment fields', () => {
      expect(comment.filePath).toBe('src/Main.java');
      expect(comment.severity).toBe('MAJOR');
      expect(comment.suggestedFix).toBe('Usar null check');
    });
  });

  describe('VpcrFileInput', () => {
    const file: VpcrFileInput = {
      path: 'src/Main.java',
      originalContent: 'public class Main {}',
      modifiedContent: 'public class Main { public static void main(String[] args) {} }',
    };

    it('should have path and both contents', () => {
      expect(file.path).toBe('src/Main.java');
      expect(file.originalContent).toBe('public class Main {}');
      expect(file.modifiedContent).toContain('main');
    });
  });

  describe('VpcrCommentDraft', () => {
    const draft: VpcrCommentDraft = {
      filePath: 'src/Main.java',
      targetType: 'FILE',
      startLine: 1,
      endLine: 1,
      side: 'NEW',
      prPart: null,
      branchRole: null,
      severity: 'MINOR',
      body: 'Comentario de prueba',
      suggestedFix: null,
    };

    it('should have all draft fields', () => {
      expect(draft.body).toBe('Comentario de prueba');
      expect(draft.severity).toBe('MINOR');
      expect(draft.startLine).toBe(1);
      expect(draft.endLine).toBe(1);
    });
  });

  describe('VpcrDiffLine', () => {
    const line: VpcrDiffLine = {
      kind: 'ADD',
      oldLine: null,
      newLine: 1,
      content: 'new line',
      noNewlineAtEndOfFile: false,
    };

    it('should have line kind and content', () => {
      expect(line.kind).toBe('ADD');
      expect(line.content).toBe('new line');
      expect(line.newLine).toBe(1);
    });
  });
});
