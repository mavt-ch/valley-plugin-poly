import { React, api } from '../city/runtime'
import { campusText, uiText } from '../city/localization'
import { loadModel, useCity } from '../city/store'
import { formatDate, formatMetres, formatNumber } from '../city/format'
import { createInfo, type InfoRow } from '../info'
import { createSkeletons } from '../skeleton'
import { BUILDINGS, addressOf } from './data'
import { loadLevels, useCampus, useSelection } from './store'

/** The campus map's Info: the selected building, its floor and picked room, and in 3D the clicked building and the model. */
export function CampusInfo() {
  const selection = useSelection()
  const campus = useCampus()
  const city = useCity()
  const in3d = selection.view === '3d'
  React.useEffect(() => { loadLevels() }, [])
  React.useEffect(() => { if (in3d) void loadModel() }, [in3d])
  const info = createInfo(api)
  const building = selection.building
  const levels = (building && campus.levels?.get(building.code)) || []
  const level = levels.find(item => item.id === selection.level)
  const room = building && campus.room?.level.split('.')[1] === building.code ? campus.room : null
  const clicked = in3d ? city.selected : null
  const index = in3d ? city.index : null
  const floors = campus.levelsStatus === 'ready' ? (levels.length ? formatNumber(levels.length) : campusText('floors.none')) : campus.levelsStatus === 'error' ? '—' : createSkeletons(React).bar(48, { className: 'inline' })
  const rows: InfoRow[] = [
    ...(building ? [
      ['building', campusText('properties.building'), building.code],
      ['address', campusText('properties.address'), addressOf(building)],
      ['campus', campusText('properties.campus'), campusText(`group.${building.campus}`)],
      ['floors', campusText('properties.floors'), floors],
      ['floor', campusText('properties.floor'), level ? level.name || level.id.split('.').pop() : null],
      ['rooms', campusText('group.rooms'), level && campus.rooms.get(level.id) ? formatNumber(campus.rooms.get(level.id)!.length) : null],
      ['room', campusText('properties.room'), room?.name],
      ['roomType', campusText('room.type'), room?.type],
      ['roomUse', campusText('room.use'), room?.use],
      ['page', 'ETH', building.link ? info.link(building.link, campusText('building.link')) : null],
    ] as InfoRow[] : [['ethBuildings', uiText('footer.buildings'), formatNumber(BUILDINGS.length)]] as InfoRow[]),
    ['egid', uiText('building.egid'), clicked?.egid],
    ['height', uiText('building.height'), clicked ? formatMetres(clicked.height) : null],
    ['ground', uiText('building.ground'), clicked ? `${formatMetres(clicked.ground)} ${uiText('unit.asl')}` : null],
    ['roof', uiText('building.roof'), clicked ? `${formatMetres(clicked.roof)} ${uiText('unit.asl')}` : null],
    ['tiles', uiText('footer.tiles'), index ? `${formatNumber(city.loadedTiles)} / ${formatNumber(index.stats.tiles)}` : null],
    ['modelBuildings', uiText('model.title'), index ? `${formatNumber(index.stats.buildings)} ${uiText('footer.buildings')}` : null],
    ['date', uiText('footer.date'), index ? formatDate(index.source.date) : null],
  ]
  return info.rows(rows)
}
