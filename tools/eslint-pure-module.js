/**
 * Keeps rule modules deterministic: the same input must give the same result on every device.
 *
 * Works on the syntax tree and its scopes, so strings, comments and local variables that
 * happen to share a name are never reported. Globals are an allowlist: anything not listed is
 * rejected, including globals nobody thought of.
 *
 * Known limit: it does not follow values. A date *string* held in a variable and passed to
 * `new Date(value)`, or a constructor reached through reflection, is not detected.
 */

const ALLOWED_GLOBALS = new Set([
  'undefined', 'NaN', 'Infinity',
  'Object', 'Array', 'String', 'Number', 'Boolean', 'Symbol', 'BigInt', 'JSON', 'RegExp', 'Promise',
  'Map', 'Set', 'WeakMap', 'WeakSet', 'Iterator',
  'ArrayBuffer', 'DataView', 'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array',
  'Int32Array', 'Uint32Array', 'BigInt64Array', 'BigUint64Array', 'Float32Array', 'Float64Array',
  'Error', 'TypeError', 'RangeError', 'SyntaxError', 'AggregateError',
  'parseInt', 'parseFloat', 'isNaN', 'isFinite',
]);

/** Results depend on the device's time zone or language. */
const LOCAL_MEMBERS = new Set([
  'getDate', 'getDay', 'getFullYear', 'getHours', 'getMinutes', 'getMonth', 'getSeconds', 'getYear', 'getTimezoneOffset',
  'setDate', 'setFullYear', 'setHours', 'setMinutes', 'setMonth', 'setSeconds', 'setYear',
  'toDateString', 'toTimeString',
  'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString',
  'localeCompare', 'toLocaleUpperCase', 'toLocaleLowerCase',
]);

function staticName(node, computed) {
  if (!computed && node.type === 'Identifier') return node.name;
  if (node.type === 'Literal') return String(node.value);
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked;
  return null;
}

/** `Math.max` yes; `Math.random`, `Math[key]`, `const M = Math` and `const { max } = Math` no. */
function isAllowedMath({ parent }, node) {
  if (parent.type !== 'MemberExpression' || parent.object !== node) return false;
  const name = staticName(parent.property, parent.computed);
  return name !== null && name !== 'random';
}

/** Only `Date.UTC(...)` and `new Date(x)` with one argument that is not visibly a string. */
function isAllowedDate({ parent }, node) {
  if (parent.type === 'MemberExpression' && parent.object === node) {
    return staticName(parent.property, parent.computed) === 'UTC';
  }
  if (parent.type !== 'NewExpression' || parent.callee !== node || parent.arguments.length !== 1) return false;
  const [argument] = parent.arguments;
  return (
    argument.type !== 'SpreadElement' &&
    argument.type !== 'TemplateLiteral' &&
    !(argument.type === 'Literal' && typeof argument.value === 'string')
  );
}

export const pureModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      global: '`{{name}}` is not available in rule modules. Pass what you need in as an argument.',
      math: 'Use Math only as `Math.name`, and never `Math.random`. Pass randomness in as an argument.',
      date: 'Use only `Date.UTC(...)` and `new Date(milliseconds)`. Pass the current time in as an argument.',
      local: '`{{name}}` depends on the device\'s time zone or language. Use UTC methods or compare code points.',
      dynamicImport: 'Rule modules may not load code dynamically or import types inline.',
      importMeta: 'Rule modules may not read `import.meta`.',
      ambient: 'Rule modules may not declare outside values with `declare`.',
      reference: 'Rule modules may not add type libraries with a triple-slash reference.',
      jsx: 'Rule modules may not contain JSX.',
    },
  },
  create(context) {
    const { sourceCode } = context;

    function checkGlobal(reference) {
      const node = reference.identifier;
      if (reference.isTypeReference && !reference.isValueReference) return;
      const { name } = node;
      if (name === 'Math') {
        if (!isAllowedMath(node, node)) context.report({ node, messageId: 'math' });
      } else if (name === 'Date') {
        if (!isAllowedDate(node, node)) context.report({ node, messageId: 'date' });
      } else if (!ALLOWED_GLOBALS.has(name)) {
        context.report({ node, messageId: 'global', data: { name } });
      }
    }

    function checkMember(node, nameNode, computed) {
      const name = staticName(nameNode, computed);
      if (name !== null && LOCAL_MEMBERS.has(name)) context.report({ node, messageId: 'local', data: { name } });
    }

    const report = (messageId) => (node) => { context.report({ node, messageId }); };

    return {
      Program() {
        const { globalScope } = sourceCode.scopeManager;
        const references = new Set(globalScope.through);
        for (const variable of globalScope.variables) {
          if (variable.defs.length === 0) for (const reference of variable.references) references.add(reference);
        }
        references.forEach(checkGlobal);

        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === 'Line' && /^\/\s*<reference\s/.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: 'reference' });
          }
        }
      },
      MemberExpression(node) { checkMember(node, node.property, node.computed); },
      'ObjectPattern > Property'(node) { checkMember(node, node.key, node.computed); },
      ImportExpression: report('dynamicImport'),
      TSImportType: report('dynamicImport'),
      MetaProperty(node) { if (node.meta.name === 'import') context.report({ node, messageId: 'importMeta' }); },
      ':matches(VariableDeclaration, FunctionDeclaration, TSDeclareFunction, ClassDeclaration, TSModuleDeclaration)[declare=true]': report('ambient'),
      JSXElement: report('jsx'),
      JSXFragment: report('jsx'),
    };
  },
};
