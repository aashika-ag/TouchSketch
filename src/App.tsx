import { Link, Route, Routes } from 'react-router-dom';
import Home from './teacher/Home';
import Editor from './teacher/Editor';
import StudentPage from './student/StudentPage';

export default function App(){
 return <Routes>
  <Route path="/" element={<Home/>}/>
  <Route path="/edit/:id" element={<Editor/>}/>
  <Route path="/l/:id" element={<StudentPage/>}/>
  <Route path="*" element={<main className="page narrow"><h1>Page not found</h1><Link to="/">Back to start</Link></main>}/>
 </Routes>
}
