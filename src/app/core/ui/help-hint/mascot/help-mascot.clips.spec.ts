import { resolveClipRoles, shortClipName } from './help-mascot.clips';

describe('help mascot clips', () => {
  it('drops the armature prefix', () => {
    expect(shortClipName('CharacterArmature|Wave')).toBe('Wave');
    expect(shortClipName('Idle')).toBe('Idle');
  });

  it('picks the clips of a ground pet with the usual set (zombie, yeti, ninja...)', () => {
    const names = [
      'CharacterArmature|Death',
      'CharacterArmature|Idle',
      'CharacterArmature|Jump',
      'CharacterArmature|No',
      'CharacterArmature|Run',
      'CharacterArmature|Walk',
      'CharacterArmature|Wave',
      'CharacterArmature|Yes',
    ];

    expect(resolveClipRoles(names)).toEqual({
      idle: 'CharacterArmature|Idle',
      greet: 'CharacterArmature|Wave',
      hop: 'CharacterArmature|Jump',
      cheer: 'CharacterArmature|Wave',
      sig: 'CharacterArmature|Wave',
    });
  });

  it('picks the clips of a flying pet (ghost, demon, dragon...)', () => {
    const names = [
      'CharacterArmature|Death',
      'CharacterArmature|Fast_Flying',
      'CharacterArmature|Flying_Idle',
      'CharacterArmature|Headbutt',
      'CharacterArmature|No',
      'CharacterArmature|Yes',
    ];

    expect(resolveClipRoles(names)).toEqual({
      idle: 'CharacterArmature|Flying_Idle',
      greet: 'CharacterArmature|Yes',
      hop: 'CharacterArmature|Yes',
      cheer: 'CharacterArmature|Fast_Flying',
      sig: 'CharacterArmature|No',
    });
  });

  it('picks the robot clips, which have their own names', () => {
    const names = [
      'RobotArmature|Robot_Dance',
      'RobotArmature|Robot_Idle',
      'RobotArmature|Robot_Jump',
      'RobotArmature|Robot_ThumbsUp',
      'RobotArmature|Robot_Wave',
    ];

    const roles = resolveClipRoles(names);

    expect(roles.idle).toBe('RobotArmature|Robot_Idle');
    expect(roles.cheer).toBe('RobotArmature|Robot_Dance');
    expect(roles.hop).toBe('RobotArmature|Robot_Jump');
    expect(roles.greet).toBe('RobotArmature|Robot_Wave');
  });

  it('uses only what the model has: the fox eats, it does not wave', () => {
    const names = ['Attack', 'Death', 'Eating', 'Gallop', 'Idle', 'Idle_2', 'Jump_ToIdle', 'Walk'];

    const roles = resolveClipRoles(names);

    expect(roles.idle).toBe('Idle');
    expect(roles.hop).toBe('Jump_ToIdle');
    expect(roles.sig).toBe('Eating');
    expect(roles.greet).toBeUndefined();
    expect(roles.cheer).toBeUndefined();
  });

  it('works with a model that has a single idle-like clip, or none at all', () => {
    expect(resolveClipRoles(['Bat_Attack', 'Bat_Flying', 'Bat_Hit'])).toEqual({
      idle: 'Bat_Flying',
    });
    expect(resolveClipRoles(['jump', 'walk'])).toEqual({ hop: 'jump', cheer: 'jump' });
    expect(resolveClipRoles([])).toEqual({});
  });
});
