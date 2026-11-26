# Apiit 2.0 — проект API и архитектуры

Статус: ядро, HTTP Executor и стандартный Fetch-адаптер реализованы в рабочей ветке. Сценарии других протоколов показывают возможности SPI. Состав поставки и проверки описаны в §16.

## 1. Назначение

Apiit — декларативный типизированный инструментарий построения прикладного API-слоя, независимый от протокола взаимодействия. Основная модель оригинального Apiit сохраняется: **Host → Endpoint → Execution**. Конкретный механизм исполнения определяется Executor.

Принципы:

- Endpoint создаётся из Host и вызывается как обычная функция, сохраняя поля и методы.
- Вызов возвращает управляемый Execution, совместимый с `await`, а не просто Promise.
- HTTP, RPC, WebSocket, WebTransport и IPC — потенциальные реализации Executor, а не встроенные предположения ядра.
- Потоки — полноценный способ взаимодействия; классификация режимов принадлежит Executor, а не ядру.
- Все Endpoint принимают один логический Input и опциональные ExecutionOptions; вызывающий не распределяет данные по протокольным полям.
- API организуется по доменам средствами TypeScript; обязательного Mapper или собственного DSL нет.
- Генерация из Swagger/OpenAPI и Postman — отдельный инструмент разработки.
- Ядро Apiit не имеет внешних runtime-зависимостей (zero-dependency); событийная инфраструктура реализуется внутри ядра.
- Apiit не управляет прикладным состоянием, кешем сущностей, бизнес-транзакциями или UI.

## 2. Host

Окончательная форма фабрики: `host(executor, options?)`.

```ts
import { host } from 'apiit';
import { http } from 'apiit/http';

export const backend = host(http({ baseURL: '/api' }));
```

С опциональной конфигурацией:

```ts
export const backend = host(
    http({
        baseURL: '/api',
        credentials: 'same-origin',
        middleware: [authorization],
    }),
    {
        middleware: [logging, tracing],
    },
);
```

Первый аргумент определяет протокол и его настройки; второй — общие настройки Host. Host служит долгоживущим контекстом и фабрикой endpoint. Тип Executor определяет допустимые декларации и доступные расширения.

```ts
const backend = host(http({ baseURL: '/api' }));
const remote = host(rpc({ connection }));
const events = host(websocket({ url }));
const transfer = host(webtransport({ url }));
const worker = host(ipc({ port }));
```

Другие Executor здесь иллюстрируют целевой API, а не обязательный состав первого релиза.

### Контракт и жизненный цикл Host (согласовано)

Host — callable object, долгоживущий контекст и фабрика Endpoint. Он хранит Executor, компонует middleware, предоставляет контекст исполнения и наблюдение за исполнениями. Постоянный реестр созданных Endpoint не ведётся.

Универсальные поля: `executor`, `state`, `options`, `endpoint`, `dispose()`. Executor может добавлять собственные поля и методы. Состояния Host: `active`, `disposing`, `disposed`; состояние соединения отдельно и принадлежит Executor.

`dispose()` идемпотентен: прекращает приём новых исполнений, отменяет активные и освобождает принадлежащие Host ресурсы через Executor. Host дожидается очистки исполнений перед вызовом `executor.dispose()`. Правила владения внешними соединениями определяет Executor. Расширения Host, Endpoint и Execution не могут переопределять зарезервированные поля ядра или нарушать его инварианты; коллизии диагностируются при создании объекта.

## 3. Endpoint

```ts
import { backend } from '../host';
import { json } from 'apiit/http';

export const get = backend.endpoint({
    method: 'GET',
    path: '/users/:id',
    response: json<User>(),
});

export const list = backend.endpoint({
    method: 'GET',
    path: '/users',
    response: json<User[]>(),
});

export const create = backend.endpoint({
    method: 'POST',
    path: '/users',
    body: json<CreateUser>(),
    response: json<User>(),
});
```

```ts
const user = await get({ id: '42' });
const users = await list();
const created = await create({ name: 'Alex' });
```

Endpoint — callable object, а не объект с обязательным методом `request()`.

```ts
get.definition;
get.host;
get.metadata;
get.method;
get.path;
get.buildUrl({ id: '42' });
```

Последние три свойства — расширения HTTP Executor, не часть универсального контракта.

```ts
type InvocationArgs<Input> =
    [Input] extends [void]
        ? [input?: undefined, options?: ExecutionOptions]
        : undefined extends Input
            ? [input?: Input, options?: ExecutionOptions]
            : [input: Input, options?: ExecutionOptions];

type Endpoint<Input, E, Definition, H, Extensions extends object> = {
    (...args: InvocationArgs<Input>): E;
    readonly host: H;
    readonly definition: Readonly<Definition>;
    readonly metadata: Readonly<EndpointMetadata>;
} & Readonly<Extensions>;
```

Внутри callable facade может быть обычной функцией с добавленными свойствами. Proxy и наследование от Function не требуются. Неизменяемость декларации на runtime-уровне должна быть обеспечена отдельно от TypeScript `readonly`.

### Единая сигнатура вызова (согласовано)

`endpoint(input, options?)` — универсальная форма вызова для всех Executor. Input представляет прикладные данные, а не протокольное представление. Executor определяет тип Input и преобразует его согласно декларации, но не определяет произвольную позиционную сигнатуру. Input может быть объектом, примитивом, бинарными данными или потоком. Для отсутствующего входа допустим вызов `endpoint()`; параметры исполнения передаются как `endpoint(undefined, options)`.

Например, `calculate({ a: 10, b: 20 })` может быть преобразован RPC Executor в позиционный массив `[10, 20]`. Вызывающий об этом не знает. Произвольные tuple-сигнатуры и `.with()` не входят в согласованный API. Приведённый выше conditional type — эскиз, требующий проверки компилятором.

Endpoint подготавливается один раз при создании, связан с Host и неизменяем; отдельные вызовы создают независимые Execution. Изменение состояния Host или Executor не изменяет декларацию Endpoint.

### Параметры HTTP

Сохраняется возможность передавать плоский объект параметров. Path-параметры выводятся из литерала пути; распределение остальных параметров задаётся декларацией.

```ts
const update = backend.endpoint({
    method: 'PATCH',
    path: '/users/:id',
    query: { notify: optional(boolean()) },
    body: json<{ name: string; email: string }>(),
    response: json<User>(),
});

await update({
    id: '42',
    notify: true,
    name: 'Alex',
    email: 'user@example.com',
});
```

`id` относится к path, `notify` — к query, оставшиеся поля — к body. Конфликты имён должны разрешаться явно; отсутствующие обязательные параметры должны диагностироваться. Runtime-валидация опциональна; `json<T>()` сам по себе не доказывает соответствие данных типу T. Допускается упрощённая декларация с явными generic-параметрами:

```ts
const get = backend.endpoint<UserInput, User>({
    method: 'GET',
    path: '/users/:id',
});
```

### Уточнение распределения входных данных (согласовано)

HTTP Executor компилирует правила распределения при подготовке Endpoint. По умолчанию path-параметры извлекаются из шаблона, явно обозначенные поля идут в query или headers, остальные поля объекта для GET/HEAD идут в query, для методов с допустимым телом — в JSON body. Имена могут отображаться на другие протокольные имена; одно поле не дублируется неявно между назначениями. Отсутствие обязательного path-параметра и неоднозначные декларации диагностируются. `undefined` в полях объекта пропускается, `false`, `0` и пустая строка сохраняются; массивы query по умолчанию кодируются повторяющимися параметрами, вложенные объекты требуют явной стратегии. Null в JSON сохраняется, в query его семантику определяет сериализатор.

Body может формироваться из оставшихся полей, целого Input, выбранного поля или типизированной функции преобразования. Выбор структуры отделён от кодирования. Runtime-валидация прикладной схемы опциональна; протокольные проверки обязательны. Собственный DSL не требуется. Названия `params`, `headerParams`, `from`, `select` и точные типы деклараций остаются предварительными.

### Прямой вызов Host

Предлагаемый дополнительный DX для одноразовых операций:

```ts
const health = await backend({
    method: 'GET',
    path: '/health',
    response: json<HealthStatus>(),
});
```

Прямой вызов и вызов Endpoint должны использовать один механизм исполнения. Согласованная форма: `backend(definition, input, options?)`; при отсутствии входа допустим `backend(definition)`. Семантически эквивалентно `backend.endpoint(definition)(input, options)`.

## 4. Execution

```ts
const execution = get({ id: '42' });
execution.id;
execution.state;
execution.signal;
const user = await execution;
```

Базовый контракт (эскиз):

```ts
type ExecutionState =
    | 'pending'
    | 'running'
    | 'completed'
    | 'failed'
    | 'cancelled';

interface Execution<T, Events extends object = ExecutionEvents>
    extends PromiseLike<T> {
    readonly id: string;
    readonly state: ExecutionState;
    readonly signal: AbortSignal;
    readonly result: Promise<T>;
    readonly completed: Promise<void>;
    cancel(reason?: unknown): void;
    on<K extends keyof Events>(
        event: K,
        handler: (event: Events[K]) => void,
    ): () => void;
}
```

`await execution` эквивалентен ожиданию `result`. `completed` обозначает успешное окончание всего исполнения. Протокольные стадии, метаданные и события предоставляются Executor. Терминальный переход состояния происходит только один раз. При ошибке или отмене незавершённые обещания отклоняются; уже разрешённый результат не изменяется. Реализация должна исключить необработанные отклонения вспомогательных Promise, если потребитель ими не пользуется.

```ts
const execution = get({ id: '42' }, { signal: controller.signal });
execution.cancel();
```

Отмена конкретной операции не должна закрывать разделяемое соединение. Удалённая отмена возможна только при поддержке соответствующим протоколом.

### Уточнение жизненного цикла Execution (согласовано)

Вызов Endpoint автоматически инициирует исполнение; Executor запускается в ближайшей microtask, если исполнение ещё не отменено. `await` не инициирует исполнение. Ленивый запуск и отдельный `start()` отсутствуют.

Core владеет состоянием, Promise и отменой. Доступность результата независима от состояния. `resolve` допускается один раз; `complete` требует ранее предоставленного результата; `succeed(output)` атомарно фиксирует результат и успешное завершение (включая `undefined` для void). Терминальный переход единственный. Возврат из `execute` не означает завершения; исключение или отклонение возвращённого Promise обрабатывается ядром. Поздние сигналы после терминального перехода не изменяют состояние. При отмене Core немедленно фиксирует `cancelled` и уведомляет Executor через AbortSignal; это не гарантирует удалённую отмену.

Executor регистрирует cleanup-обработчики конкретного исполнения через `onCleanup`. Core запускает очистку при любом терминальном исходе; асинхронная очистка не меняет результат. Host при dispose ожидает очистку принадлежащих ему исполнений. Ошибки подписчиков не меняют жизненный цикл. При ошибке после resolve уже предоставленный результат сохраняется, а completed отклоняется.

## 5. Режимы взаимодействия

Следующая классификация описывает распространённые варианты, но не является закрытым перечислением ядра. Executor определяет семантику, тип результата и расширения Execution. Новые режимы не требуют изменения Core при соблюдении SPI.

| Режим | Вход | Выход |
|---|---|---|
| Unary | Значение | Значение |
| Server streaming | Значение | Поток |
| Client streaming | Поток | Значение |
| Duplex | Поток | Поток |
| Notification | Значение | Нет прикладного ответа |

Режимы доступны в зависимости от возможностей Executor. Уведомление без ответа не должно выдавать локальное завершение отправки за подтверждение удалённой обработки.

### Server streaming

```ts
const generate = backend.endpoint({
    method: 'POST',
    path: '/generate',
    body: json<Prompt>(),
    response: sse<Token>((event) => parseToken(event.data)),
});

for await (const token of generate({ prompt: 'Hello' })) {
    render(token);
}
```

### Client streaming

```ts
const upload = backend.endpoint({
    method: 'POST',
    path: '/upload',
    body: stream(),
    response: json<UploadResult>(),
});

const result = await upload(file.stream());
```

### Duplex

```ts
const exchange = transfer.endpoint({
    mode: 'duplex',
    input: binary(),
    output: binary(),
});

const execution = exchange();
await Promise.all([
    source.pipeTo(execution.writable),
    (async () => {
        for await (const chunk of execution) consume(chunk);
    })(),
]);
```

Конкретный контракт duplex-декларации зависит от Executor. Браузерный Fetch не предоставляет полноценный duplex.

## 6. Потоковое исполнение

```ts
interface StreamExecution<T> extends
    Execution<ReadableStream<T>>, AsyncIterable<T> {}

interface DuplexExecution<Input, Output> extends StreamExecution<Output> {
    readonly writable: WritableStream<Input>;
}
```

```ts
const execution = generate(input);
const stream = await execution;
await stream.pipeTo(destination);
await execution.completed;
```

Получение потока не означает завершение операции. Отмена доступна до терминального состояния. Ошибка после выдачи потока передаётся через поток и `completed`.

Используются стандартные Web Streams, TransformStream и backpressure, насколько это позволяет конкретный транспорт. По умолчанию поток имеет одного потребителя; `for await` и `pipeTo` не могут одновременно читать один поток без явного разделения.

### Уточнение владения потоками (согласовано)

Потоки не являются специальной сущностью Core. Общие типы и инструменты могут предоставляться опциональным модулем `apiit/streams`; AsyncIterable и writable являются расширениями Execution. AsyncIterable читает тот же ReadableStream, который возвращается через result, без неявного tee, повторного запроса или подписки.

Executor владеет протокольными ресурсами и обеспечивает ограниченную буферизацию и backpressure в пределах возможностей транспорта. Для источника, который невозможно приостановить, политика переполнения задаётся Executor; по умолчанию для надёжного потока переполнение является ошибкой. Потеря данных допустима только согласно явной семантике источника или выбранной политике.

Сохраняется нативная семантика Web Streams: досрочный выход из итератора по умолчанию отменяет поток; `values({ preventCancel: true })` позволяет продолжить чтение позже; `releaseLock()` не отменяет поток. Для обычного одностороннего потока естественное завершение означает completed, отмена потребителем — cancelled, ошибка источника — failed. Executor сообщает об этих переходах через SPI. Непотребляемый поток не отменяется автоматически; применяются ограниченная буферизация, явно заданный timeout и отмена Execution или Host. GC не является механизмом освобождения ресурсов.

Duplex представляет одно Execution с независимыми направлениями; writable может быть доступен до resolve(readable). При поддержке half-close закрытие одного направления не закрывает другое автоматически. Условия полного завершения определяет Executor. Отмена Execution прекращает всё принадлежащее ему взаимодействие, но не обязана закрывать разделяемое соединение.

Поток может быть непосредственно Input либо полем Input. Автоматический retry допустим только при допустимости повтора, воспроизводимости входа, отсутствии уже предоставленного результата и корректном прекращении предыдущей попытки. Core не буферизует весь поток ради retry. Освобождение протокольных ресурсов производится Executor через cleanup SPI.

## 7. Codecs

Вместо закрытого перечисления форматов — расширяемые кодеки, принадлежащие Executor или его расширениям.

| HTTP codec | Результат декодирования |
|---|---|
| `json<T>()` | T |
| `text()` | string |
| `binary()` | ArrayBuffer |
| `blob()` | Blob |
| `formData()` | FormData |
| `stream()` | ReadableStream<Uint8Array> |
| `sse<T>(decode)` | ReadableStream<T> |
| `ndjson<T>()` | ReadableStream<T> |
| `empty()` | void |
| `raw()` | Сырой ответ транспорта. Для Fetch это Response |

```ts
const xml = httpCodec({
    encode(value) { return serializeXml(value); },
    async decode(response) { return parseXml(await text().decode(response)); },
});
```

Пользовательские кодеки равноправны встроенным. Возможности кодирования и декодирования могут различаться. SSE требует явно определённого преобразования событий в T. Доступ к raw Response передаёт владение телом потребителю; декодер не должен конкурировать с ним за чтение. Метаданные ответа можно предоставить отдельно.

### HTTP Executor и заменяемый Transport (согласовано)

HTTP Executor реализует семантику HTTP независимо от конкретного транспорта. Fetch — транспорт по умолчанию, но не фундамент архитектуры. HTTP-запрос и ответ могут иметь потоковые тела; обычное получение JSON, текста и бинарного значения представляет собой потребление и декодирование тела. Не требуется принудительно превращать каждое небольшое тело запроса в ReadableStream: кодек и транспорт выбирают подходящее представление.

```ts
const backend = host(http({
    baseURL: '/api',
    transport: fetchTransport(),
}));
```

HTTP Transport предоставляет собственный контракт запроса, ответа и возможностей; он не должен быть ограничен типами Fetch, если это лишает альтернативный транспорт поддерживаемой им семантики. В частности, тип сырого ответа и доступность trailers могут зависеть от транспорта. Точная форма контракта и кодеков уточняется отдельно.

Концептуальные capabilities: requestStreaming, responseStreaming, fullDuplex, uploadProgress, trailers. Executor обязан учитывать реальные возможности транспорта и диагностировать неподдерживаемые требования, а не эмулировать их скрытой полной буферизацией. HTTP/3 сам по себе не означает доступность full-duplex в браузерном Fetch: браузерный API потокового запроса ограничен half-duplex. Альтернативный нативный транспорт может предоставлять full-duplex без изменений Core или прикладной сигнатуры Endpoint.

Разделение ответственности: Core — жизненный цикл Execution; HTTP Executor — HTTP-семантика и распределение Input; HTTP Transport — фактический обмен; Encoder/Decoder — представление и потребление данных. Потоковые расширения и правила завершения из §6 сохраняются.

## 8. Middleware

Общие middleware задаются на уровне Host и Endpoint; протокольные — на уровне Executor.

```ts
const backend = host(
    http({ baseURL: '/api', middleware: [authorization] }),
    { middleware: [logging, tracing] },
);

const get = backend.endpoint({
    method: 'GET',
    path: '/users/:id',
    response: json<User>(),
    middleware: [audit],
});
```

```ts
const authorization: HttpMiddleware = async (context, next) => {
    context.headers.set('Authorization', `Bearer ${await getToken()}`);
    return next(context);
};
```

Универсальный middleware не зависит от HTTP-заголовков, Response и иных протокольных типов. Порядок композиции, границы `next()` и наблюдение за окончанием потокового исполнения требуют формального контракта. Retry должен учитывать идемпотентность, возможность повторного чтения входного потока и факт выдачи результата потребителю.

### Уточнение семантики Middleware (согласовано)

- Core использует onion-композицию в порядке Host → Endpoint → Executor. `next()` вызывается не более одного раза; возврат без вызова `next()` и без исключения считается нарушением контракта, если исполнение ещё активно и не отменено.
- Invocation lifecycle (инициирование) отделён от Execution lifecycle (полное взаимодействие). Возврат из `next()` не означает завершения Execution; наблюдение осуществляется через `result`, `completed` и события.
- Middleware получает наблюдаемый контекст без управляющих методов Executor SPI; не подменяет прикладной Input или типизированный результат.
- Metadata изолирована для каждого Execution, доступна Middleware и Executor, поддерживает ключи Symbol, не сериализуется автоматически и не является частью Input.
- Retry принадлежит Executor или его протокольной цепочке. Отдельная попытка не является отдельным Execution и не переводит его в терминальное состояние до исчерпания политики повтора. Повтор допустим только при воспроизводимости входа, допустимости повторного взаимодействия, отсутствии опубликованного результата и корректной очистке предыдущей попытки.
- Динамическая регистрация Host middleware поддерживается через `use()` с идемпотентной отпиской. Цепочка фиксируется при инициировании Execution; изменения затрагивают только новые вызовы.
- Протокольные middleware и их контексты определяются Executor; Core не знает HTTP-заголовков, RPC metadata и других протокольных деталей.

## 9. События и ошибки

```ts
const execution = downloadFile({ id: '42' });
const unsubscribe = execution.on('progress:download', ({ loaded, total }) => {
    console.log(loaded, total);
});
execution.on('state', state => console.log(state));
execution.on('error', error => console.error(error));
```

Базовые события типизированы; Executor может добавлять свои. HTTP download progress является расширением, а стандартный Fetch не гарантирует upload progress. Ошибки наблюдателей не должны изменять исход операции.

### Внутренняя событийная инфраструктура

Зависимость `mitt` удаляется. Вместо неё ядро предоставляет собственный минимальный типизированный EventEmitter на стандартных `Map` и `Set` JavaScript.

```ts
type Unsubscribe = () => void;
type EventHandler<T> = (event: T) => void;

interface EventSubscriber<Events> {
    on<K extends keyof Events>(
        event: K,
        handler: EventHandler<Events[K]>,
    ): Unsubscribe;

    once<K extends keyof Events>(
        event: K,
        handler: EventHandler<Events[K]>,
    ): Unsubscribe;

    off<K extends keyof Events>(
        event: K,
        handler: EventHandler<Events[K]>,
    ): void;
}

// Внутренний контракт ядра, не публичный интерфейс потребителя.
interface EventEmitter<Events> extends EventSubscriber<Events> {
    emit<K extends keyof Events>(
        event: K,
        payload: Events[K],
    ): void;
}
```

Требования:

- Строгая типизация имён событий и соответствующих payload; Executor может расширять карту событий.
- Детерминированный порядок вызова обработчиков — порядок регистрации.
- Ошибки наблюдателей изолируются от исполнения и не препятствуют вызову остальных обработчиков.
- Возвращаемая функция отписки идемпотентна; `once()` удаляет подписку до вызова обработчика, в том числе при повторном входе.
- Освобождение ссылок на обработчики при отписке и завершении жизненного цикла соответствующего владельца событий.
- `emit()` доступен только внутреннему механизму публикации; потребителям предоставляется интерфейс подписки.

Точные правила изменения набора подписок во время публикации и диагностики ошибок наблюдателей подлежат уточнению в спецификации событий.

```ts
type ExecutionErrorKind =
    | 'preparation' | 'encoding' | 'transport' | 'protocol'
    | 'decoding' | 'validation' | 'middleware' | 'cancelled' | 'timeout' | 'internal';

interface ExecutionError extends Error {
    readonly kind: ExecutionErrorKind;
    readonly executionId: string;
    readonly cause?: unknown;
}

interface HttpError extends ExecutionError {
    readonly kind: 'protocol';
    readonly status: number;
    readonly headers: Headers;
    readonly data: unknown;
}

interface RpcError extends ExecutionError {
    readonly kind: 'protocol';
    readonly code: number;
    readonly data: unknown;
}
```

Ядро не знает структуры протокольных ошибок. Ошибки сериализации и декодирования не классифицируются как сетевые.

### Уточнение ошибок, событий и расширений (согласовано)

- Ошибки декларации Host/Endpoint — синхронные исключения; ошибки конкретного вызова существующего Endpoint — через Execution. Диагностика инфраструктуры отделена от исхода исполнения. Для прямого вызова Host ошибки подготовки конкретного вызова также предоставляются через Execution.
- Универсальная классификация ExecutionErrorKind включает `middleware` наряду с ранее перечисленными причинами. Исходная ошибка сохраняется в `cause`. Executor расширяет структуру ошибки протокольными полями; проверки типов выполняются через type guards. Тип отклонения Promise не гарантируется TypeScript; `execution.error` и событие ошибки типизируются отдельно.
- Явная отмена и внешний AbortSignal приводят к `cancelled`; timeout Apiit — к `failed` с kind `timeout`, даже если для остановки транспорта используется AbortSignal.
- Базовые события Execution: `state` (previous/current), `result`, `completed`, `error`, `cancelled`. Терминальные события взаимоисключающие, а результат может быть предоставлен до терминального перехода. Базовые события публикует только Core. Executor добавляет собственные события без коллизий.
- Host публикует `execution:created`, `execution:completed`, `execution:failed`, `execution:cancelled` и `state`. Хранится только множество активных исполнений и исполнений с незавершённой очисткой, без истории.
- EventEmitter синхронный, порядок регистрации детерминирован; обычный `on()` идемпотентен для одинакового обработчика, отписка идемпотентна, `once()` удаляется до вызова. Snapshot подписок исключает новые подписки из текущей публикации и пропускает удалённые. Отклонения асинхронных обработчиков и синхронные исключения изолируются. Replay отсутствует. Lifecycle-публикации и реентерабельные переходы сериализуются; точный алгоритм и момент фиксации перехода требуют проверки прототипом.
- События предназначены для наблюдения, а не передачи прикладных потоковых данных; потоки предоставляются через потоковые контракты.
- Опциональный `HostOptions.diagnostics` принимает Diagnostic с severity, source, code, message, cause?, executionId?. Ошибки наблюдателей, cleanup и поздние нарушения SPI диагностируются, не меняя терминальный исход. Ошибка диагностического обработчика не вызывает рекурсивную диагностику. Принудительного вывода в консоль нет.
- Расширения Host, Endpoint, Execution, событий, ошибок, деклараций и протокольных контекстов типизированы и предоставляются непосредственно, без обязательного service locator. Коллизии с Core, включая зарезервированные свойства функций и thenable-семантику, запрещены; расширения не изменяют сигнатуру вызова и lifecycle-инварианты. Точные generic-контракты требуют проверки.

## 10. Executor SPI

Executor — основная архитектурная граница, не просто Transport. Он определяет формат декларации Endpoint, способы подготовки и исполнения, поддерживаемые режимы, типы входа/выхода, протокольные метаданные, события и ошибки. Transport — внутренний механизм доставки данных, если он необходим конкретному Executor.

Ядро владеет базовым жизненным циклом Execution. Executor сообщает о доступности результата и окончательном завершении раздельно.

`Executor<D, F>` подготавливает `PreparedEndpoint<Contract<F, Definition>>`.
`EndpointTypes` задаёт семейство типов. Executor может вычислять Input, Output
и расширения через `this['definition']`. Подготовленный контракт получает
`ExecutionContext<Output, Events>`. Через `extendExecution()` он может вернуть
например `writable` до запуска и зарегистрировать освобождение ресурсов через
`onCleanup()`.

Согласованная семантика: Executor предоставляет `prepare(definition)` и `execute(prepared, input, context)` (либо эквивалентное внутреннее представление подготовленного контракта). Подготовка выполняется один раз: проверка декларации, компиляция шаблонов, подготовка преобразований и расширений. Executor обслуживает множество разнотипных Endpoint; Input и Output принадлежат конкретному контракту, а не экземпляру Executor. Core создаёт Host, Endpoint и Execution, управляет базовым жизненным циклом, отменой и событиями; Executor отвечает за протокол, соединения, преобразования и кодеки. Executor не создаёт универсальный Execution и не меняет его состояние напрямую.

Связь между декларацией, Input, результатом, картой событий и расширениями
проверяется компилятором на примере разнотипных операций одного Executor.
Отдельные тесты проверяют, что расширение предоставляет writable до готовности
результата и освобождает ресурсы при частичной инициализации или отмене.

Жизненный цикл соединения отделён от жизненного цикла операции. Для мультиплексированных протоколов Executor отвечает за корреляцию запросов, подписки и очистку ресурсов. Правила владения и закрытия соединений требуют отдельного контракта.

Пример RPC:

```ts
const remote = host(rpc({ connection }));
const getDocument = remote.endpoint({
    method: 'documents.get',
    input: type<DocumentId>(),
    output: type<Document>(),
});
const document = await getDocument(input);
```

## 11. Организация API приложения

```text
src/api/
├── host.ts
├── users/
│   ├── endpoints.ts
│   ├── types.ts
│   └── index.ts
├── documents/
│   ├── endpoints.ts
│   ├── types.ts
│   └── index.ts
└── inference/
    ├── endpoints.ts
    ├── types.ts
    └── index.ts
```

Каждый домен импортирует соответствующий Host и создаёт endpoint из него. Композиция опциональна и выполняется обычными средствами TypeScript:

```ts
import * as users from './users';
import * as documents from './documents';
import * as inference from './inference';

export const api = { users, documents, inference };
```

```ts
await api.users.get({ id: '42' });
await api.documents.list();
for await (const token of api.inference.generate(input)) render(token);
```

Не вводятся обязательные `defineApi`, `bind`, Mapper, специальный синтаксис дерева или runtime-генерация. Независимые определения могут остаться внутренней моделью.

## 12. Code Generation

Отдельный dev-инструмент, не зависимость runtime.

```bash
apiit gen from swagger ./swagger.json --out ./src/api
apiit gen from openapi ./openapi.yaml --out ./src/api
apiit gen from postman ./collection.json --out ./src/api
```

```ts
// apiit.config.ts — предлагаемый формат
export default {
    source: { type: 'openapi', path: './openapi.yaml' },
    output: {
        path: './src/api',
        host: { import: '@/api/host', name: 'backend' },
        groupBy: 'tags',
    },
};
```

Генератор читает источник через адаптер, нормализует описание и выпускает обычный TypeScript: типы, endpoint и экспорты по доменам. Сам Host остаётся под управлением приложения. Сгенерированные endpoint используют тот же API, что и написанные вручную. IR генератора не является частью runtime.

Swagger/OpenAPI дают схемы контрактов; Postman может содержать только примеры и запросы, поэтому отсутствующие типы не следует выдумывать. В перспективе возможны OpenRPC, AsyncAPI, Protobuf и пользовательские источники. Политика повторной генерации и сохранения ручных изменений требует уточнения.

## 13. Пакетная структура (согласовано)

Один npm-пакет `apiit`, единая версия и независимые внутренние модули. Физическое разделение на пакеты на текущем этапе не требуется. Публичные границы определяются subpath exports.

```text
apiit/
├── src/
│   ├── core/
│   │   ├── host/
│   │   ├── endpoint/
│   │   ├── execution/
│   │   ├── executor/
│   │   ├── middleware/
│   │   ├── events/
│   │   └── errors/
│   ├── http/
│   │   ├── executor/
│   │   ├── request/
│   │   ├── response/
│   │   ├── codecs/
│   │   ├── middleware/
│   │   ├── ports/
│   │   └── adapters/fetch/
│   ├── rpc/
│   ├── websocket/
│   ├── webtransport/
│   ├── ipc/
│   ├── streams/
│   ├── testing/
│   └── index.ts
├── tools/codegen/
├── tests/
├── specs/
├── package.json
└── tsconfig.json
```

Публичные точки входа: `apiit`, `apiit/core`, `apiit/http`, `apiit/http/fetch`, `apiit/streams`, `apiit/testing`. Остальные (`apiit/rpc`, `apiit/websocket`, `apiit/webtransport`, `apiit/ipc`) добавляются по мере реализации. Наличие модуля в целевой структуре не означает обязательность его реализации в первом релизе.

Пример конфигурации ESM-only exports (точные пути определяются сборкой):

```json
{
    "name": "apiit",
    "version": "2.0.0",
    "type": "module",
    "sideEffects": false,
    "exports": {
        ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" },
        "./core": { "types": "./dist/core/index.d.ts", "import": "./dist/core/index.js" },
        "./http": { "types": "./dist/http/index.d.ts", "import": "./dist/http/index.js" },
        "./http/fetch": { "types": "./dist/http/adapters/fetch/index.d.ts", "import": "./dist/http/adapters/fetch/index.js" },
        "./streams": { "types": "./dist/streams/index.d.ts", "import": "./dist/streams/index.js" },
        "./testing": { "types": "./dist/testing/index.d.ts", "import": "./dist/testing/index.js" }
    },
    "dependencies": {}
}
```

**ESM-only — согласованное обязательное требование.** Пакет распространяется исключительно в формате нативных ESModules (`"type": "module"`), без CommonJS-сборки, dual-package режима и отдельной ветки `require` в exports. Для каждой публичной точки входа поставляются TypeScript declarations. Использование библиотеки не требует bundler; модульная структура должна допускать tree-shaking. Библиотека не включает полифилы: совместимость определяется поддержкой ESM и необходимых платформенных API. Предпочтительна единая сборка через `tsc` с сохранением модульной структуры, если она удовлетворяет требованиям к разрешению импортов и exports.

`sideEffects: false` допустимо только при фактическом отсутствии побочных эффектов импорта. Импорт Core не должен загружать конкретные Executor или инициировать соединения. Внутренние модули за пределами exports не являются публичным API. Направление зависимостей проверяется архитектурными тестами: Core не зависит от Executor и адаптеров; протокольные модули зависят от собственных портов, конкретные адаптеры подключаются в точках композиции.

### Политика зависимостей

Обязательные runtime-зависимости распространяемого пакета отсутствуют. `mitt` исключается. Core, стандартный HTTP Executor, Fetch Adapter, базовые кодеки, streams и testing реализуются средствами платформы. Dev-зависимости допустимы. Subpath exports не изолируют npm-зависимости при установке, поэтому внешние интеграции при необходимости используют опциональные peer dependencies без обязательного импорта из Core. Codegen остаётся dev-инструментом; его способ распространения и зависимости уточняются в рамках вопроса №10, без преждевременного выделения отдельного npm-пакета.

### Версионирование и публикация

Единая версия SemVer, changelog и release pipeline. Apiit 2.0 — намеренный breaking release. Возможность будущего физического разделения пакетов сохраняется, но не является текущим требованием. Детали миграции и проверка сборки остаются открытыми.

## 14. Границы ответственности

| Компонент | Ответственность |
|---|---|
| Host | Контекст и фабрика Endpoint |
| Endpoint | Вызываемый контракт с метаданными |
| Execution | Конкретное управляемое исполнение |
| Executor | Протокольная семантика и исполнение |
| Codec | Преобразование представления данных |
| Middleware | Композиционное расширение поведения |
| Codegen | Генерация декларативного TypeScript |
| Приложение | Доменная логика, состояние, кеширование и синхронизация |

## 15. Итоговый DX

```ts
// api/host.ts
import { host } from 'apiit';
import { http } from 'apiit/http';

export const backend = host(http({ baseURL: '/api' }));
```

```ts
// api/users/endpoints.ts
import { backend } from '../host';
import { json } from 'apiit/http';

export const get = backend.endpoint({
    method: 'GET',
    path: '/users/:id',
    response: json<User>(),
});
```

```ts
// api/inference/endpoints.ts
import { backend } from '../host';
import { json, sse } from 'apiit/http';

export const generate = backend.endpoint({
    method: 'POST',
    path: '/generate',
    body: json<Prompt>(),
    response: sse<Token>((event) => parseToken(event.data)),
});
```

```ts
// Application
import * as users from '@/api/users';
import * as inference from '@/api/inference';

const user = await users.get({ id: '42' });
const execution = inference.generate({ prompt: 'Hello' });
for await (const token of execution) render(token);
```

## 16. Реализация и проверка

| Контракт | Где проверяется |
| --- | --- |
| Host, Endpoint и Execution | `tests/Core/host.test.ts` проверяет жизненный цикл, события, таймаут, middleware и очистку |
| Executor SPI и расширения | `tests/Core/ExecutionExtensions.test.ts` проверяет ранний writable, отмену при подготовке и зарезервированные события |
| HTTP и возможности транспорта | `tests/Http/` проверяет формирование запроса, кодеки, потоковые режимы, прогресс, full-duplex, trailers и повтор |
| Границы модулей | `tests/Architecture/DependencyBoundaries.test.ts` проверяет, что ядро независимо от протоколов, а адаптер подключается в точке композиции |
| Публичные экспорты | `npm run test:package` устанавливает локальный npm-архив, проверяет типы и запускает примеры через нативный ESM |
| Миграция с Apiit 1.x | [README](../README.md#migrating-from-apiit-1x) показывает замену ключевых вызовов и настроек |

Публичный пакет содержит ядро, HTTP Executor, Fetch-адаптер, потоковые
контракты и тестовый транспорт. Другие протоколы в примерах показывают,
как использовать Executor SPI. Генерация кода отложена.

Версию для публикации определяет release pipeline. Проверка локального архива
выполняется до публикации и использует текущую версию из `package.json`.
