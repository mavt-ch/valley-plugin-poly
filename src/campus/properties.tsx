import { React, skeletons } from '../city/runtime'
import { campusText } from '../city/localization'
import { loadLevels, useCampus, useSelection } from './store'
import { addressOf } from './data'
import { ROOM_COLORS } from './Page'

/**
 * The Building tab of Properties: the selected building (code, address, campus, floors, ETH page) and, once one is picked,
 * its room. The tabs follow the sidebar's feature (2 Dec, on request; `ui.propertiesSegments` in config.json): Building is
 * there only while Poly's sidebar is on the campus map, 3D city only while that map shows 3D.
 */
export function BuildingProperties() {
  const selection = useSelection()
  const campus = useCampus()
  // The tab may stand beside another page than the campus map, which reads the floors itself.
  React.useEffect(() => { loadLevels() }, [])
  const building = selection.building
  if (!building) return <p className="z3d-note poly-properties-note">{campusText('properties.none')}</p>
  const levels = campus.levels?.get(building.code) ?? []
  const level = levels.find(item => item.id === selection.level)
  const room = campus.room && campus.room.level.split('.')[1] === building.code ? campus.room : null
  const roomLevel = room ? levels.find(item => item.id === room.level) : undefined
  const floors = campus.levelsStatus === 'ready' ? (levels.length ? String(levels.length) : campusText('floors.none')) : campus.levelsStatus === 'error' ? '—' : skeletons().bar(48, { className: 'inline' })
  return (
    <div className="z3d-options">
      <section>
        <div className="z3d-section-title">{campusText('properties.building')}</div>
        <dl className="z3d-facts">
          <dt>{campusText('properties.code')}</dt><dd>{building.code}</dd>
          <dt>{campusText('properties.address')}</dt><dd title={addressOf(building)}>{addressOf(building)}</dd>
          <dt>{campusText('properties.campus')}</dt><dd>{campusText(`group.${building.campus}`)}</dd>
          <dt>{campusText('properties.floors')}</dt><dd>{floors}</dd>
          {level && <><dt>{campusText('properties.floor')}</dt><dd>{level.name || level.id.split('.').pop()}</dd></>}
        </dl>
        {building.link && <p className="z3d-note"><a href={building.link} target="_blank" rel="noreferrer">{campusText('building.link')}</a></p>}
      </section>
      {room && (
        <section>
          <div className="z3d-section-title">{campusText('properties.room')}</div>
          <dl className="z3d-facts">
            <dt>{campusText('properties.room')}</dt><dd>{room.name}</dd>
            <dt>{campusText('properties.floor')}</dt><dd>{roomLevel?.name || room.level.split('.').pop()}</dd>
            {room.type && <><dt>{campusText('room.type')}</dt><dd title={room.type}>{room.type}</dd></>}
            {room.use && <><dt>{campusText('room.use')}</dt><dd title={room.use}>{room.use}</dd></>}
            <dt>{campusText('properties.kind')}</dt>
            <dd><span className="poly-properties-kind"><i style={{ background: ROOM_COLORS[room.kind] }} />{campusText(`room.kind.${room.kind}`)}</span></dd>
          </dl>
        </section>
      )}
    </div>
  )
}

