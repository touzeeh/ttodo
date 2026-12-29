import bceImg from '../assets/subjects/bce.svg'
import bcemImg from '../assets/subjects/bcem.svg'
import bmeImg from '../assets/subjects/bme.svg'
import dataStructuresImg from '../assets/subjects/data-structures.svg'
import digitalSystemImg from '../assets/subjects/digital-system.svg'
import discreteMathsImg from '../assets/subjects/discrete-maths.svg'
import eeesImg from '../assets/subjects/eees.svg'
import engineeringPhysicsImg from '../assets/subjects/engineering-physics.svg'
import maths2Img from '../assets/subjects/maths-2.svg'
import oopmImg from '../assets/subjects/oopm.svg'

const SUBJECT_IMAGES: Record<string, string> = {
  'data-structures': dataStructuresImg,
  'discrete-maths': discreteMathsImg,
  oopm: oopmImg,
  'digital-system': digitalSystemImg,
  eees: eeesImg,
  bcem: bcemImg,
  'maths-2': maths2Img,
  'engineering-physics': engineeringPhysicsImg,
  bme: bmeImg,
  bce: bceImg,
}

const SUBJECT_BG_TINTS: Record<string, string> = {
  'data-structures': '#EAF5FB',
  'discrete-maths': '#F1ECFA',
  oopm: '#EAF7F2',
  'digital-system': '#FDF2EA',
  eees: '#FAEDEF',
  bcem: '#ECEFF9',
  'maths-2': '#EAF5F6',
  'engineering-physics': '#FBF5E9',
  bme: '#F8EEF6',
  bce: '#EEF5E7',
}

export function getSubjectImage(subjectId: string): string {
  return SUBJECT_IMAGES[subjectId] ?? dataStructuresImg
}

export function getSubjectBgTint(subjectId: string): string {
  return SUBJECT_BG_TINTS[subjectId] ?? '#EEF2F8'
}
