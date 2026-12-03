<script lang="ts">
  import { formatNumber } from "../../ui/format";
  import { shownDecimals } from "../../lib/ui/slider-scale";
  import { Shuffle, RotateCcw, User, Users, TramFront, Minus, Plus } from "lucide-svelte";
  import Avatar, { type Reaction } from "../Avatar.svelte";
  import ColorPicker from "../ColorPicker.svelte";
  import NumberField from "../ui/NumberField.svelte";
  import Segmented from "../ui/Segmented.svelte";
  import Tabs from "../ui/Tabs.svelte";
  import Button from "../ui/Button.svelte";
  import IconButton from "../ui/IconButton.svelte";
  import {
    MAX_PASSENGERS,
    MAX_TRAIN_CARS,
    SEATS_PER_CART,
    MIN_PASSENGER_MASS,
    MAX_PASSENGER_MASS,
    SKIN_COLORS,
    HAIR_COLORS,
    SHIRT_COLORS,
    ACCESSORY_COLORS,
    HAIR_STYLES,
    SHIRT_STYLES,
    ACCESSORIES,
    MOODS,
    resizePassengers,
    createPassenger,
    PASSENGER_MASS_STEP,
    randomizePassenger,
    type Passenger
  } from "../../game/passengers";

  interface Props {
    passengers: Passenger[];
    cartMass: number;
    /** Carros del tren (los elegidos, o los que piden los pasajeros). */
    trainCars: number;
    /** Error de masas de la sesión (pasajero o carrito fuera de rango). */
    error?: string;
    onChange: (passengers: Passenger[]) => void;
    onCartMass: (value: number) => void;
    onTrainCars: (value: number) => void;
  }

  let { passengers, cartMass, trainCars, error = "", onChange, onCartMass, onTrainCars }: Props = $props();

  type TabId = "face" | "hair" | "clothes" | "accessories";

  const TABS: { id: TabId; label: string }[] = [
    { id: "face", label: "Rostro" },
    { id: "hair", label: "Cabello" },
    { id: "clothes", label: "Ropa" },
    { id: "accessories", label: "Accesorios" }
  ];

  /** Reacción de muestra y dónde se ve en el recorrido (nombre accesible). */
  const REACTION_OPTIONS: { value: Reaction; label: string; ariaLabel: string }[] = [
    { value: "calm", label: "Tranquilo", ariaLabel: "Tranquilo: en la estación" },
    { value: "airtime", label: "0 g", ariaLabel: "0 g: cresta de la colina" },
    { value: "scream", label: "5 g", ariaLabel: "5 g: base del loop" }
  ];

  const CAR_OPTIONS = Array.from({ length: MAX_TRAIN_CARS }, (_, position) => {
    const number = position + 1;
    return { value: String(number), label: String(number), ariaLabel: `${number} ${number === 1 ? "carro" : "carros"}` };
  });

  /** Carros que piden los pasajeros: menos no se puede. */
  let neededCars = $derived(Math.max(1, Math.ceil(passengers.length / SEATS_PER_CART)));
  /** Asientos del tren: los de todos sus carros. */
  let seats = $derived(trainCars * SEATS_PER_CART);
  /** Masa del tren: carros vacíos más pasajeros (la de la física). */
  let trainMass = $derived(trainCars * cartMass + passengers.reduce((sum, person) => sum + person.mass, 0));
  /** Asientos de cada carro, por número de pasajero (los que no tienen pasajero están libres). */
  let cars = $derived(Array.from({ length: trainCars }, (_, car) => Array.from({ length: SEATS_PER_CART }, (_, place) => car * SEATS_PER_CART + place)));

  let selected = $state(0);
  let tab = $state<TabId>("face");
  let reaction = $state<Reaction>("calm");

  let index = $derived(Math.min(selected, passengers.length - 1));
  let passenger = $derived(passengers[index]);

  function update(change: Partial<Passenger>) {
    onChange(passengers.map((person, position) => (position === index ? { ...person, ...change } : person)));
  }

  function changeCount(count: number) {
    const next = resizePassengers(passengers, count);
    selected = Math.min(selected, next.length - 1);
    onChange(next);
  }

  /** Error de masa del panel; lo anuncia el campo que lo causa. */
  const MASS_ERROR_ID = "passenger-mass-error";
  /** Paso de las masas (kg): el del campo, el del asiento y el del informe, que se leen igual. */
  const MASS_STEP = PASSENGER_MASS_STEP;

  function massOutOfRange(mass: number): boolean {
    return mass < MIN_PASSENGER_MASS || mass > MAX_PASSENGER_MASS;
  }
</script>

<div class="editor">
  <div class="count">
    <span class="cars-label"><User size={14} aria-hidden="true" /> Pasajeros</span>
    <div class="stepper">
      <IconButton label="Quitar un pasajero" icon={Minus} variant="secondary" size="sm" disabled={passengers.length <= 1} onclick={() => changeCount(passengers.length - 1)} />
      <NumberField value={passengers.length} step={1} min={1} max={MAX_PASSENGERS} label="Cantidad de pasajeros" onCommit={changeCount} />
      <IconButton label="Agregar un pasajero" icon={Plus} variant="secondary" size="sm" disabled={passengers.length >= MAX_PASSENGERS} onclick={() => changeCount(passengers.length + 1)} />
      {#if passengers.length < seats}
        <Button size="sm" onclick={() => changeCount(seats)} icon={Users}>Llenar los {seats} asientos</Button>
      {/if}
    </div>
  </div>

  <div class="cars">
    <span class="cars-label"><TramFront size={14} aria-hidden="true" /> Carros del tren</span>
    <Segmented label="Carros del tren" size="sm" block value={String(trainCars)} options={CAR_OPTIONS} onChange={value => onTrainCars(Number(value))} />
    {#if neededCars > 1}<small>Con {passengers.length} pasajeros, al menos {neededCars} carros.</small>{/if}
    <!-- En pantallas angostas la barra muestra solo el ícono del botón: la masa del tren se lee acá. -->
    <p class="train-mass" role="status">Masa del tren: {formatNumber(trainMass, shownDecimals(trainMass, MASS_STEP))} kg</p>
  </div>

  <div class="row">
    <span>Masa por carro (vacío)</span>
    <NumberField value={cartMass} step={1} unit="kg" label="Masa por carro (vacío)" onCommit={onCartMass} />
  </div>

  <div class="seats" role="group" aria-label="Pasajeros">
    {#each cars as car, carIndex (carIndex)}
      <div class="car" role="group" aria-label={`Carro ${carIndex + 1}`}>
        <span class="car-name" aria-hidden="true">Carro {carIndex + 1}</span>
        <div class="car-seats">
          {#each car as seat (seat)}
            {@const person = passengers[seat]}
            {#if person}
              <button type="button" class="seat" class:active={seat === index} aria-pressed={seat === index} onclick={() => (selected = seat)}>
                <Avatar passenger={person} size={34} />
                <span>{person.name}<small>{formatNumber(person.mass, shownDecimals(person.mass, MASS_STEP))} kg</small></span>
              </button>
            {:else}
              <!-- Los pasajeros se sientan en orden: tocar un asiento libre sienta a los que faltan hasta él. -->
              <button
                type="button"
                class="seat free"
                aria-label={`Asiento libre en el carro ${carIndex + 1}: sentar pasajeros hasta este asiento`}
                title="Sentar pasajeros hasta este asiento"
                onclick={() => changeCount(seat + 1)}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            {/if}
          {/each}
        </div>
      </div>
    {/each}
  </div>

  {#if error}<p class="error" id={MASS_ERROR_ID} role="alert">{error}</p>{/if}

  {#if passenger}
    <section class="person" aria-label={`Pasajero: ${passenger.name}`}>
      <div class="preview" data-reaction={reaction}>
        <Avatar {passenger} size={104} {reaction} />
        <div class="identity">
          <label class="name">
            <span>Nombre</span>
            <input type="text" maxlength="18" value={passenger.name} oninput={event => update({ name: event.currentTarget.value })} />
          </label>
          <div class="name">
            <span>Masa</span>
            <span class="value">
              <!-- Un campo vacío o ilegible no cambia nada (sin «NaN kg»). -->
              <NumberField
                value={passenger.mass}
                step={MASS_STEP}
                unit="kg"
                label={`Masa de ${passenger.name}`}
                invalid={massOutOfRange(passenger.mass)}
                describedBy={error ? MASS_ERROR_ID : undefined}
                onCommit={value => update({ mass: value })}
              />
            </span>
          </div>
          <Segmented label="Previsualizar reacción" size="sm" block value={reaction} options={REACTION_OPTIONS} onChange={value => (reaction = value)} />
        </div>
      </div>

      <Tabs label="Personalización" tabs={TABS} active={tab} onChange={id => (tab = id as TabId)}>
        {#snippet children(current)}
      <div class="options">
        {#if current === "face"}
          <ColorPicker label="Tono de piel" value={passenger.skin} presets={SKIN_COLORS} onChange={skin => update({ skin })} />
          <fieldset class="mood">
            <legend>Actitud</legend>
            <div class="choices">
              {#each MOODS as mood (mood.id)}
                <button type="button" class="choice" class:active={passenger.mood === mood.id} aria-pressed={passenger.mood === mood.id} title={mood.description} onclick={() => update({ mood: mood.id })}>
                  {mood.label}
                </button>
              {/each}
            </div>
          </fieldset>
        {:else if current === "hair"}
          <div class="styles">
            {#each HAIR_STYLES as style (style.id)}
              <button type="button" class="style" class:active={passenger.hairStyle === style.id} aria-pressed={passenger.hairStyle === style.id} aria-label={style.label} onclick={() => update({ hairStyle: style.id })}>
                <Avatar passenger={{ ...passenger, hairStyle: style.id, accessory: "none" }} size={38} />
                <span aria-hidden="true">{style.label}</span>
              </button>
            {/each}
          </div>
          <ColorPicker label="Color del cabello" value={passenger.hair} presets={HAIR_COLORS} onChange={hair => update({ hair })} />
        {:else if current === "clothes"}
          <div class="styles three">
            {#each SHIRT_STYLES as style (style.id)}
              <button type="button" class="style" class:active={passenger.shirtStyle === style.id} aria-pressed={passenger.shirtStyle === style.id} aria-label={style.label} onclick={() => update({ shirtStyle: style.id })}>
                <Avatar passenger={{ ...passenger, shirtStyle: style.id }} size={38} />
                <span aria-hidden="true">{style.label}</span>
              </button>
            {/each}
          </div>
          <ColorPicker label="Color principal" value={passenger.shirt} presets={SHIRT_COLORS} onChange={shirt => update({ shirt })} />
          {#if passenger.shirtStyle !== "plain"}
            <ColorPicker label={passenger.shirtStyle === "stripes" ? "Color de las rayas" : "Cordones y capucha"} value={passenger.shirtAccent} presets={SHIRT_COLORS} onChange={shirtAccent => update({ shirtAccent })} />
          {/if}
        {:else}
          <div class="styles three">
            {#each ACCESSORIES as item (item.id)}
              <button type="button" class="style" class:active={passenger.accessory === item.id} aria-pressed={passenger.accessory === item.id} aria-label={item.label} onclick={() => update({ accessory: item.id })}>
                <Avatar passenger={{ ...passenger, accessory: item.id }} size={38} />
                <span aria-hidden="true">{item.label}</span>
              </button>
            {/each}
          </div>
          {#if passenger.accessory !== "none"}
            <ColorPicker label="Color del accesorio" value={passenger.accessoryColor} presets={ACCESSORY_COLORS} onChange={accessoryColor => update({ accessoryColor })} />
          {/if}
        {/if}
      </div>
        {/snippet}
      </Tabs>

      <div class="actions">
        <Button size="sm" variant="secondary" onclick={() => update(randomizePassenger(passenger, Date.now() + index))} icon={Shuffle}>Sorprendeme</Button>
        <Button size="sm" variant="secondary" onclick={() => update({ ...createPassenger(passenger.id), mass: passenger.mass })} icon={RotateCcw}>Restablecer aspecto</Button>
      </div>
    </section>
  {/if}
</div>

<style>
  .editor {
    display: grid;
    gap: 12px;
  }

  .cars {
    display: grid;
    gap: 6px;
  }

  .train-mass {
    display: none;
    margin: 0;
    font-size: 12.5px;
    font-weight: var(--weight-bold);
    color: var(--text-soft);
  }

  /* El mismo corte en que WorkshopBar esconde el texto del botón de pasajeros. */
  @media (max-width: 860px) {
    .train-mass {
      display: block;
    }
  }

  .cars-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 800;
  }

  .cars small {
    color: var(--muted);
    font-size: 11.5px;
    line-height: 1.4;
  }

  .row,
  .name {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12.5px;
    font-weight: 800;
  }

  .value {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--muted);
  }

  input {
    height: 30px;
    padding: 0 8px;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    font: inherit;
    font-size: 13px;
    font-weight: 800;
    color: var(--text);
  }

  input[type="text"] {
    width: 110px;
  }

  .count {
    display: grid;
    gap: 6px;
  }

  .stepper {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .seats {
    display: grid;
    gap: 8px;
  }

  .car {
    display: grid;
    gap: 4px;
  }

  .car-name {
    font-size: 11px;
    font-weight: 800;
    color: var(--muted);
  }

  .car-seats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .seat {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 0;
    min-height: 76px;
    gap: 2px;
    padding: 6px 4px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 12.5px;
    font-weight: 800;
    text-align: left;
    cursor: pointer;
  }

  .seat span {
    display: grid;
    max-width: 100%;
    text-align: center;
  }

  .seat span,
  .seat small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .seat.free {
    border-style: dashed;
    background: transparent;
    color: var(--muted);
  }

  .seat.free:hover {
    border-color: var(--primary);
    color: var(--primary);
  }

  .seat small {
    font-size: 10.5px;
    font-weight: 700;
    color: var(--muted);
  }

  .seat.active {
    border-color: var(--primary);
    box-shadow: 0 0 0 2px var(--primary-soft);
  }

  .error {
    margin: 0;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--danger-soft);
    color: var(--danger-text);
    font-size: 12px;
    font-weight: 700;
  }

  .person {
    display: grid;
    gap: 10px;
    padding: 10px;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface-soft);
  }

  .preview {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 10px;
  }

  .identity {
    display: grid;
    gap: 8px;
  }

  .options {
    display: grid;
    gap: 10px;
  }

  .mood {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  /* Mismo rótulo que los grupos de color. */
  .mood legend {
    margin-bottom: var(--space-2);
    color: var(--text-soft);
    font-size: var(--text-12);
    font-weight: var(--weight-bold);
  }

  .choices {
    display: flex;
    gap: 6px;
  }

  .choice {
    flex: 1;
    height: 30px;
    border: 1px solid var(--border);
    border-radius: 9px;
    background: var(--surface);
    color: var(--text-soft);
    font: inherit;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }

  .choice.active,
  .style.active {
    border-color: var(--primary);
    color: var(--primary-strong);
    box-shadow: 0 0 0 2px var(--primary-soft);
  }

  .styles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }

  .style {
    display: grid;
    justify-items: center;
    gap: 2px;
    padding: 6px 4px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--text-soft);
    font: inherit;
    font-size: 11px;
    font-weight: 800;
    cursor: pointer;
  }

  .actions {
    display: flex;
    gap: 6px;
  }
</style>
