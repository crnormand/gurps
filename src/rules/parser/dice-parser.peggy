{{
  import { DicePlusAdds } from "../dice.js"
}}

start
  = whitespace number:integer [dD] faces:integer? whitespace modifier:modifier? whitespace multiplier:multiplier? whitespace minimum:"!"? whitespace !. {
      return new DicePlusAdds({
        number,
        faces: faces ?? undefined,
        modifier: modifier ?? undefined,
        multiplier: multiplier ?? undefined,
      }, minimum !== null)
    }

integer
  = digits:$[0-9]+ { return parseInt(digits, 10) }

modifier
  = sign:[+\-‐–−] digits:$[0-9]+ { return parseInt((sign === "+" ? "+" : "-") + digits, 10) }

multiplier
  = [xX*×✕] whitespace value:integer { return value }

whitespace
  = [ \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*
